import { useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { Users, UserMinus, UserPlus, X } from 'lucide-react';
import { Spinner } from '../../components/ui/kit';
import { useAuthStore } from '../../store/authStore';
import { apiClient } from '../../services/api';
import { useApiData } from '../../hooks/useApiData';
import { apiErrorMessage } from '../../types/api';

interface Member {
  id: number;
  user_id: number;
  name: string;
  email: string;
  role: string;
  joined_at: string;
}

const ROLE_STYLES: Record<string, string> = {
  owner: 'bg-purple-500/15 text-purple-500',
  admin: 'bg-amber-500/15 text-amber-500',
  recruiter: 'bg-(--accent-primary)/15 text-(--accent-primary)',
};

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

export default function UserManagement() {
  const { activeOrganization, dbUser, isOrgOwner } = useAuthStore();
  const orgId = activeOrganization?.id;
  const { data, loading, reload } = useApiData<Member[]>(orgId ? `/api/admin/members?organization_id=${orgId}` : null);
  const members = data ?? [];

  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'recruiter' | 'admin'>('recruiter');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const closeInvite = () => {
    setIsInviteOpen(false);
    setInviteError(null);
    setInviteEmail('');
    setInviteRole('recruiter');
  };

  const removeMember = async (member: Member) => {
    if (!window.confirm(`Remove ${member.name} from ${activeOrganization?.name}?`)) return;
    try {
      await apiClient.delete(`/api/admin/members/${member.id}?organization_id=${orgId}`);
      toast.success(`${member.name} was removed`);
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to remove member'));
    }
  };

  const updateRole = async (member: Member, role: string) => {
    try {
      await apiClient.put(`/api/admin/members/${member.id}/role?organization_id=${orgId}`, { role });
      toast.success(`${member.name} is now ${role === 'admin' ? 'an admin' : 'a recruiter'}`);
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to update role'));
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    try {
      setInviteLoading(true);
      setInviteError(null);
      await apiClient.post(`/api/admin/members?organization_id=${orgId}`, { email: inviteEmail.trim(), role: inviteRole });
      toast.success(`${inviteEmail.trim()} was added to the team`);
      closeInvite();
      reload();
    } catch (err) {
      setInviteError(apiErrorMessage(err, 'Failed to invite member'));
    } finally {
      setInviteLoading(false);
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary) flex items-center gap-3">
            <Users className="w-7 h-7 text-(--accent-primary)" /> Team
          </h1>
          <p className="text-(--text-secondary) mt-1">
            {members.length > 0 ? `${members.length} ${members.length === 1 ? 'member' : 'members'} in ${activeOrganization?.name}` : `People who can access ${activeOrganization?.name}`}
          </p>
        </div>
        <button
          onClick={() => setIsInviteOpen(true)}
          className="inline-flex items-center gap-2 bg-(--accent-primary) hover:bg-(--accent-hover) text-white px-4 py-2.5 rounded-xl font-semibold shadow-lg shadow-(color:--accent-glow) transition"
        >
          <UserPlus className="w-4 h-4" /> Add member
        </button>
      </div>

      <div className="glass-card overflow-hidden hover:translate-y-0!">
        {loading ? (
          <div className="p-12 flex justify-center"><Spinner size={28} /></div>
        ) : members.length === 0 ? (
          <p className="p-12 text-center text-(--text-secondary)">No members found in this organization.</p>
        ) : (
          <ul className="divide-y divide-(--border-color)">
            {members.map((member) => {
              const isMe = member.user_id === dbUser?.id;
              const canChangeRole = isOrgOwner && !isMe && member.role !== 'owner';
              const canRemove = !isMe && member.role !== 'owner';
              return (
                <li key={member.id} className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 sm:px-6 hover:bg-(--bg-secondary)/50 transition-colors">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-linear-to-br from-[#7A1535] via-[#A3264A] to-[#E07A93] text-white text-sm font-bold flex items-center justify-center shrink-0">
                      {initials(member.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-(--text-primary) truncate">
                        {member.name} {isMe && <span className="text-xs font-medium text-(--text-muted)">(you)</span>}
                      </p>
                      <p className="text-sm text-(--text-secondary) truncate">{member.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-6 pl-13 sm:pl-0">
                    {canChangeRole ? (
                      <select
                        value={member.role}
                        onChange={(e) => updateRole(member, e.target.value)}
                        aria-label={`Role for ${member.name}`}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase cursor-pointer outline-none border-0 ${ROLE_STYLES[member.role] ?? ROLE_STYLES.recruiter}`}
                      >
                        <option value="admin">Admin</option>
                        <option value="recruiter">Recruiter</option>
                      </select>
                    ) : (
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${ROLE_STYLES[member.role] ?? ROLE_STYLES.recruiter}`}>
                        {member.role}
                      </span>
                    )}
                    <span className="text-sm text-(--text-muted) w-24 hidden md:inline">
                      {new Date(member.joined_at).toLocaleDateString()}
                    </span>
                    <button
                      onClick={() => removeMember(member)}
                      disabled={!canRemove}
                      className="p-2 rounded-lg text-(--error) hover:bg-(--error)/10 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors"
                      title={canRemove ? 'Remove access' : isMe ? "You can't remove yourself" : "The owner can't be removed"}
                      aria-label={`Remove ${member.name}`}
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {isInviteOpen && createPortal(
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={closeInvite}>
          <div role="dialog" aria-modal="true" aria-labelledby="invite-title" className="bg-(--bg-card) border border-(--border-color) rounded-2xl max-w-md w-full shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <h2 id="invite-title" className="text-xl font-bold text-(--text-primary)">Add a team member</h2>
              <button onClick={closeInvite} className="p-1 rounded-lg text-(--text-muted) hover:text-(--text-primary)" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-(--text-secondary) mt-1 mb-6">
              They need a Talvix account first. You can also share your organization's invite code from Settings.
            </p>

            <form onSubmit={handleInvite} className="space-y-4">
              <label className="block">
                <span className="block text-sm font-medium text-(--text-secondary) mb-1.5">Email address</span>
                <input type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} required autoFocus placeholder="recruiter@example.com" className="glass-input w-full px-3 py-2.5" />
              </label>
              <label className="block">
                <span className="block text-sm font-medium text-(--text-secondary) mb-1.5">Role</span>
                <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as 'recruiter' | 'admin')} className="glass-input w-full px-3 py-2.5">
                  <option value="recruiter">Recruiter — works on jobs and applicants</option>
                  <option value="admin">Admin — also manages the team and analytics</option>
                </select>
              </label>

              {inviteError && (
                <p className="rounded-lg p-3 text-sm bg-(--error)/10 text-(--error) border border-(--error)/30">{inviteError}</p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={closeInvite} className="px-4 py-2 font-medium text-(--text-secondary) hover:text-(--text-primary)">Cancel</button>
                <button type="submit" disabled={inviteLoading || !inviteEmail.trim()} className="bg-(--accent-primary) hover:bg-(--accent-hover) disabled:opacity-50 text-white px-5 py-2 rounded-xl font-semibold transition">
                  {inviteLoading ? 'Adding…' : 'Add member'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
