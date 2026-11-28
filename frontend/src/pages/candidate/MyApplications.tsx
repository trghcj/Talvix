/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { apiClient } from '../../services/api';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { safeUrl } from '../../utils/safeUrl';

type ApplicationType = Record<string, any>;

const MyApplications = () => {
  const [applications, setApplications] = useState<ApplicationType[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchApplications = async () => {
    try {
      const response = await apiClient.get('/api/applications');
      setApplications(response.data);
    } catch (error) {
      console.error("Error fetching applications", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchApplications();
  }, []);

  const handleAcceptOffer = async (appId: number) => {
    try {
      await apiClient.post(`/api/applications/${appId}/accept-offer`);
      toast.success("Offer Accepted! Congratulations!");
      fetchApplications();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to accept offer");
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6" style={{ color: 'var(--text-primary)' }}>My Applications</h1>

      {loading ? (
        <p style={{ color: 'var(--text-secondary)' }}>Loading applications...</p>
      ) : applications.length === 0 ? (
        <div style={{ padding: '40px', background: 'var(--bg-card)', borderRadius: '12px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          You haven't applied to any jobs yet.
          <br /><br />
          <Link to="/dashboard/candidate/jobs" style={{ padding: '8px 16px', background: '#6366f1', color: 'var(--text-primary)', borderRadius: '8px', textDecoration: 'none' }}>
            Browse Jobs
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '16px' }}>
          {applications.map(app => (
            <div key={app.id} style={{ background: 'var(--bg-card)', padding: '24px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', color: 'var(--text-primary)', marginBottom: '8px' }}>
                    {app.job?.title} at{' '}
                    {safeUrl(app.job?.organization?.website_url) ? (
                      <a href={safeUrl(app.job?.organization?.website_url)} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {app.job?.organization?.name}
                      </a>
                    ) : (
                      app.job?.organization?.name
                    )}
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', marginBottom: '8px' }}>Applied on {new Date(app.applied_at).toLocaleDateString()}</p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '4px' }}>Current Status</p>
                  <span style={{
                    padding: '6px 12px',
                    borderRadius: '4px',
                    fontSize: '0.9rem',
                    fontWeight: 'bold',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    color: app.status === 'Rejected' ? '#f87171' : app.status === 'Hired' ? '#4ade80' : '#60a5fa'
                  }}>
                    {app.status}
                  </span>
                </div>
              </div>

              {app.interview && (
                <div style={{ background: 'var(--bg-secondary)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <h4 style={{ color: 'var(--text-primary)', fontWeight: 'bold', marginBottom: '12px' }}>📅 Interview Scheduled</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Date & Time</p>
                      <p style={{ color: '#e2e8f0', fontWeight: '500' }}>{new Date(app.interview.date).toLocaleString()}</p>
                    </div>
                    <div>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Meeting Link</p>
                      {new Date(app.interview.date) < new Date() ? (
                        <p style={{ color: '#ef4444', fontWeight: 'bold' }}>Interview Closed</p>
                      ) : app.interview.meet_link ? (
                        <a href={app.interview.meet_link} target="_blank" rel="noopener noreferrer" style={{ color: '#6366f1', textDecoration: 'none', fontWeight: '500' }}>
                          Join Google Meet
                        </a>
                      ) : (
                        <p style={{ color: '#e2e8f0' }}>TBD</p>
                      )}
                    </div>
                    {app.job?.organization?.owner?.email && (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Contact Company</p>
                        <a href={`mailto:${app.job.organization.owner.email}`} style={{ color: '#6366f1', textDecoration: 'none', fontWeight: '500' }}>
                          {app.job.organization.owner.email}
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {app.scorecards && app.scorecards.length > 0 && (
                <div style={{ background: 'var(--bg-secondary)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <h4 style={{ color: 'var(--text-primary)', fontWeight: 'bold', marginBottom: '12px' }}>📝 Interview Feedback</h4>
                  <div style={{ display: 'grid', gap: '12px' }}>
                    {app.scorecards.map((sc: any) => (
                      <div key={sc.id} style={{ background: '#2d3748', padding: '12px', borderRadius: '6px' }}>
                        <p style={{ color: '#e2e8f0', fontWeight: 'bold', marginBottom: '8px' }}>Interviewer: {sc.interviewer_name}</p>
                        <div style={{ display: 'flex', gap: '12px', marginBottom: '8px' }}>
                          <span style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>Communication: {sc.communication_score}/10</span>
                          <span style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>Technical: {sc.technical_score}/10</span>
                          <span style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>Culture: {sc.culture_score}/10</span>
                        </div>
                        {sc.comments && (
                          <p style={{ color: '#94a3b8', fontSize: '0.9rem', fontStyle: 'italic' }}>"{sc.comments}"</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {app.offer_letter_url && app.status === 'Offer Extended' && (
                <div style={{ background: '#064e3b', padding: '16px', borderRadius: '8px', border: '1px solid #059669', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h4 style={{ color: '#34d399', fontWeight: 'bold', marginBottom: '4px' }}>🎉 Offer Extended!</h4>
                    <p style={{ color: '#a7f3d0', fontSize: '0.9rem' }}>Please review your offer letter and accept it to proceed.</p>
                  </div>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <a
                      href={app.offer_letter_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ padding: '8px 16px', background: 'transparent', border: '1px solid #34d399', color: '#34d399', borderRadius: '6px', textDecoration: 'none', fontWeight: 'bold', fontSize: '14px' }}
                    >
                      View PDF
                    </a>
                    <button
                      onClick={() => handleAcceptOffer(app.id)}
                      style={{ padding: '8px 16px', background: '#34d399', color: '#064e3b', borderRadius: '6px', border: 'none', fontWeight: 'bold', cursor: 'pointer', fontSize: '14px' }}
                    >
                      Accept Offer
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyApplications;
