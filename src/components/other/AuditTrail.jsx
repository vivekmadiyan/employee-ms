import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FaClockRotateLeft, FaMagnifyingGlass, FaShieldHalved, FaXmark } from 'react-icons/fa6';
import { getAuditEventsApi } from '../../api';
import PdfExportButton from './PdfExportButton';
import './AuditTrail.css';

const actionLabels = {
  'account.profile_updated': 'Updated account profile',
  'account.password_reset': 'Reset account password',
  'employee.created': 'Added employee account',
  'employee.updated': 'Updated employee details',
  'employee.access_deactivated': 'Deactivated employee access',
  'employee.access_restored': 'Restored employee access',
  'invitation.created': 'Created employee invitation',
  'invitation.resent': 'Resent employee invitation',
  'invitation.revoked': 'Revoked employee invitation',
  'invitation.accepted': 'Invitation accepted',
  'integration.slack_configured': 'Connected Slack',
  'integration.slack_tested': 'Verified Slack delivery',
  'integration.slack_removed': 'Disconnected Slack',
  'task.created': 'Created task',
  'task.updated': 'Updated task',
  'task.archived': 'Archived task',
  'task.restored': 'Restored task',
  'task.status_changed': 'Changed task status',
  'task.comment_added': 'Added task comment',
  'task.bulk_archive': 'Bulk archived tasks',
  'task.bulk_restore': 'Bulk restored tasks',
  'task.bulk_priority': 'Bulk updated task priority',
  'leave.requested': 'Requested leave',
  'leave.approved': 'Approved leave request',
  'leave.rejected': 'Declined leave request',
  'leave.cancelled': 'Cancelled leave request'
};

// Unique category groups for filter dropdown
const ACTION_CATEGORIES = [
  { label: 'All actions', value: '' },
  { label: 'Account', value: 'account.' },
  { label: 'Employee', value: 'employee.' },
  { label: 'Invitation', value: 'invitation.' },
  { label: 'Integration', value: 'integration.' },
  { label: 'Task', value: 'task.' },
  { label: 'Leave', value: 'leave.' },
];

const describeDetails = details => {
  if (!details || typeof details !== 'object') return '';
  if (details.assigneeId) return `Assignee ID ${details.assigneeId}${details.priority ? ` · ${details.priority} priority` : ''}`;
  if (details.previousStatus && details.status) return `${details.previousStatus} → ${details.status}`;
  if (details.updatedCount !== undefined) {
    return `${details.updatedCount} updated · ${details.skippedCount || 0} skipped${details.priority ? ` · ${details.priority} priority` : ''}`;
  }
  if (details.assigneeChanged || details.dueDateChanged) {
    return [
      details.assigneeChanged ? 'Assignee changed' : '',
      details.dueDateChanged ? 'Due date changed' : ''
    ].filter(Boolean).join(' · ');
  }
  if (details.email) return details.email;
  if (details.startDate && details.endDate) return `${details.startDate} – ${details.endDate}${details.leaveType ? ` · ${details.leaveType}` : ''}`;
  return '';
};

export default function AuditTrail() {
  const auditRef = useRef(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filter state
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      setEvents(await getAuditEventsApi());
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Could not load the audit trail.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
    window.addEventListener('ems:workspace-updated', loadEvents);
    return () => window.removeEventListener('ems:workspace-updated', loadEvents);
  }, [loadEvents]);

  // Derived filtered list
  const filteredEvents = useMemo(() => {
    const q = search.toLowerCase().trim();
    return events.filter(event => {
      // Category filter
      if (categoryFilter && !event.action.startsWith(categoryFilter)) return false;

      // Date filter (YYYY-MM-DD)
      if (dateFilter) {
        const eventDate = new Date(event.createdAt).toISOString().slice(0, 10);
        if (eventDate !== dateFilter) return false;
      }

      // Text search across actor name, action label, details
      if (q) {
        const label = (actionLabels[event.action] || '').toLowerCase();
        const actor = (event.actorName || '').toLowerCase();
        const details = describeDetails(event.details).toLowerCase();
        if (!actor.includes(q) && !label.includes(q) && !details.includes(q)) return false;
      }

      return true;
    });
  }, [events, search, categoryFilter, dateFilter]);

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setDateFilter('');
  };
  const hasFilters = search || categoryFilter || dateFilter;

  return (
    <section ref={auditRef} className="dashboard-card audit-trail" aria-labelledby="audit-trail-heading">
      <header className="audit-header">
        <span className="audit-mark"><FaClockRotateLeft aria-hidden="true" /></span>
        <div className="audit-intro">
          <h2 id="audit-trail-heading">Security &amp; Workspace Audit Trail</h2>
          <p>Review recent account, access, and workflow changes.</p>
        </div>
        <PdfExportButton targetRef={auditRef} title="Export PDF" />
      </header>

      <div className="print-export-control audit-filters">
        <div className="audit-search">
          <FaMagnifyingGlass aria-hidden="true" />
          <input type="search" placeholder="Search by actor, action, or details…" value={search}
            onChange={event => setSearch(event.target.value)} aria-label="Search audit events" />
        </div>
        <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}
          aria-label="Filter by action category">
          {ACTION_CATEGORIES.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
        </select>
        <input type="date" value={dateFilter} onChange={event => setDateFilter(event.target.value)} aria-label="Filter by date" />
        {hasFilters && (
          <button type="button" className="audit-clear" onClick={clearFilters} aria-label="Clear all filters">
            <FaXmark aria-hidden="true" /> Clear
          </button>
        )}
      </div>

      {error && <p role="alert" className="audit-error">{error}</p>}

      {loading && !events.length ? (
        <p role="status" className="audit-empty">Loading audit events…</p>
      ) : filteredEvents.length ? (
        <>
          <p className="audit-count">
            {filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'} {hasFilters ? 'matching filters' : 'total'}
          </p>
          <ol className="audit-events">
            {filteredEvents.map(event => {
              const detail = describeDetails(event.details);
              return (
                <li key={event.id} className="audit-event">
                  <span className="audit-event-mark"><FaShieldHalved aria-hidden="true" /></span>
                  <div className="audit-event-copy">
                    <p className="audit-event-action">
                      {actionLabels[event.action] || 'Workspace activity'}
                      {event.entityId && <span className="audit-entity">#{event.entityId}</span>}
                    </p>
                    <p className="audit-actor">{event.actorName}</p>
                    {detail && <p className="audit-detail">{detail}</p>}
                  </div>
                  <time dateTime={event.createdAt}>
                    {new Date(event.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </time>
                </li>
              );
            })}
          </ol>
        </>
      ) : !error ? (
        <p className="audit-empty">{hasFilters ? 'No events match your filters.' : 'No security activity has been recorded yet.'}</p>
      ) : null}
      {loading && events.length > 0 && <p role="status" className="audit-count">Refreshing activity…</p>}
    </section>
  );
}
