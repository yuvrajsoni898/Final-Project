import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  UserPlus,
  Plus,
  Receipt,
  Utensils,
  BookOpen,
  CheckCircle2,
  Clock,
  Trash2,
  UploadCloud,
  X,
  Copy,
  Check,
  Building2,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { friendService } from '../services/friendService';
import { Friend, SplitExpense, ExpenseCategory, CATEGORIES } from '../types';
import { getCurrencySymbol, parseLocalDate, toLocalDateString } from '../utils/formatters';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

export const FriendsSplitPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const currencySymbol = getCurrencySymbol(profile?.currency || 'INR');

  const [friends, setFriends] = useState<Friend[]>([]);
  const [splits, setSplits] = useState<SplitExpense[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [isAddFriendOpen, setIsAddFriendOpen] = useState(false);
  const [isAddSplitOpen, setIsAddSplitOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<string | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Food' | 'Study' | 'Other'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Add Friend Form State
  const [friendName, setFriendName] = useState('');
  const [friendRoom, setFriendRoom] = useState('');
  const [friendUpi, setFriendUpi] = useState('');
  const [friendPhone, setFriendPhone] = useState('');
  const [friendColor, setFriendColor] = useState('#6366f1');

  // Add Split Form State
  const [splitTitle, setSplitTitle] = useState('');
  const [splitAmount, setSplitAmount] = useState('');
  const [splitCategory, setSplitCategory] = useState<ExpenseCategory>('Food');
  const [splitPaidBy, setSplitPaidBy] = useState('you');
  const [splitNotes, setSplitNotes] = useState('');
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>(['you']);
  const [receiptBase64, setReceiptBase64] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'split' | 'friend';
    id: string;
    label: string;
  } | null>(null);
  const [isDeletingConfirm, setIsDeletingConfirm] = useState(false);

  const userId = user?.id || 'demo-user-id';

  // Load friends and splits
  const loadData = async () => {
    try {
      setLoading(true);
      const [fetchedFriends, fetchedSplits] = await Promise.all([
        friendService.getFriends(userId),
        friendService.getSplitExpenses(userId),
      ]);
      setFriends(fetchedFriends);
      setSplits(fetchedSplits);
      // Default selection includes 'you' and all friends
      setSelectedFriendIds(['you', ...fetchedFriends.map((f) => f.id)]);
    } catch {
      showToast('Failed to load friends & splits', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [userId]);

  // Handle Add Friend
  const handleAddFriendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = friendName.trim();
    if (!cleanName || cleanName.length > 80) {
      showToast('Friend name must be between 1 and 80 characters', 'error');
      return;
    }
    if (friendUpi.trim() && !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(friendUpi.trim())) {
      showToast('Please enter a valid UPI ID (e.g. name@okaxis) or leave it blank', 'error');
      return;
    }

    try {
      await friendService.addFriend({
        user_id: userId,
        name: cleanName,
        room_or_pg: friendRoom.trim().slice(0, 120) || undefined,
        upi_id: friendUpi.trim().slice(0, 80) || undefined,
        phone: friendPhone.trim().slice(0, 20) || undefined,
        avatar_color: friendColor,
      });
      showToast(`Added ${cleanName} to your group!`, 'success');
      setFriendName('');
      setFriendRoom('');
      setFriendUpi('');
      setFriendPhone('');
      setIsAddFriendOpen(false);
      loadData();
    } catch {
      showToast('Failed to add friend', 'error');
    }
  };

  // Handle File Upload (Receipt / Bill) with strict raster MIME check & compression
  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      showToast('Only PNG, JPG, or WebP images are allowed for receipts', 'error');
      e.target.value = '';
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      showToast('Image size should be less than 4MB', 'error');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl.startsWith('data:image/')) {
        showToast('Invalid image file', 'error');
        return;
      }

      // Downscale & compress raster receipt image so storage stays fast & compact
      const img = new Image();
      img.onload = () => {
        const maxDim = 1000;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setReceiptBase64(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        setReceiptBase64(compressed);
        showToast('Bill / Receipt compressed and ready', 'success');
      };
      img.onerror = () => {
        showToast('Could not decode image file. Please choose another PNG or JPG.', 'error');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  // Handle Add Split Expense
  const handleAddSplitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(splitAmount);
    const cleanTitle = splitTitle.trim();

    if (!cleanTitle || cleanTitle.length > 150) {
      showToast('Expense title must be between 1 and 150 characters', 'error');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 10000000) {
      showToast('Please enter a valid amount between 0.01 and 1,00,00,000', 'error');
      return;
    }
    if (selectedFriendIds.length === 0) {
      showToast('Select at least one person to split with', 'error');
      return;
    }

    const sharePerPerson = Math.round((amountNum / selectedFriendIds.length) * 100) / 100;
    const paidByName =
      splitPaidBy === 'you'
        ? 'You'
        : friends.find((f) => f.id === splitPaidBy)?.name || 'Friend';

    const members = selectedFriendIds.map((id) => {
      const isYou = id === 'you';
      const friendObj = friends.find((f) => f.id === id);
      const isSettled = id === splitPaidBy; // payer is automatically marked settled
      return {
        friend_id: id,
        friend_name: isYou ? 'You' : friendObj?.name || 'Friend',
        share_amount: sharePerPerson,
        is_settled: isSettled,
      };
    });

    try {
      await friendService.addSplitExpense({
        user_id: userId,
        title: cleanTitle,
        total_amount: Math.round(amountNum * 100) / 100,
        category: splitCategory,
        paid_by: splitPaidBy,
        paid_by_name: paidByName,
        date: toLocalDateString(),
        receipt_url: receiptBase64 || undefined,
        notes: splitNotes.trim().slice(0, 300) || undefined,
        members,
      });

      showToast(`Split "${cleanTitle}" of ${currencySymbol}${amountNum} recorded!`, 'success');
      setSplitTitle('');
      setSplitAmount('');
      setSplitNotes('');
      setReceiptBase64(null);
      setIsAddSplitOpen(false);
      loadData();
    } catch {
      showToast('Failed to record split', 'error');
    }
  };

  // Toggle Settlement
  const handleToggleSettle = async (splitId: string, memberId: string) => {
    try {
      const updated = await friendService.toggleSettleMember(splitId, memberId, userId);
      setSplits(updated);
      showToast('Settlement status updated', 'success');
    } catch {
      showToast('Failed to update settlement', 'error');
    }
  };

  // Delete Split / Friend via ConfirmDialog
  const handleDeleteSplit = (splitId: string, title = 'this split record') => {
    setConfirmDelete({ kind: 'split', id: splitId, label: title });
  };

  const handleDeleteFriend = (friendId: string, name: string) => {
    setConfirmDelete({ kind: 'friend', id: friendId, label: name });
  };

  const handleConfirmDeleteAction = async () => {
    if (!confirmDelete) return;
    setIsDeletingConfirm(true);
    try {
      if (confirmDelete.kind === 'split') {
        await friendService.deleteSplitExpense(confirmDelete.id, userId);
        showToast('Split deleted', 'success');
      } else {
        await friendService.deleteFriend(confirmDelete.id, userId);
        showToast(`Removed ${confirmDelete.label}`, 'success');
      }
      setConfirmDelete(null);
      loadData();
    } catch {
      showToast(`Failed to delete ${confirmDelete.kind}`, 'error');
    } finally {
      setIsDeletingConfirm(false);
    }
  };

  // Copy UPI
  const handleCopyUpi = (upi: string) => {
    navigator.clipboard.writeText(upi);
    setCopiedUpi(upi);
    showToast(`Copied UPI ID: ${upi}`, 'success');
    setTimeout(() => setCopiedUpi(null), 2500);
  };

  // Calculations for KPI Summary
  const { totalYouAreOwed, totalYouOwe } = useMemo(() => {
    let owedToYou = 0;
    let youOwe = 0;

    splits.forEach((split) => {
      split.members.forEach((member) => {
        if (!member.is_settled) {
          if (split.paid_by === 'you' && member.friend_id !== 'you') {
            // Someone owes you
            owedToYou += member.share_amount;
          } else if (split.paid_by !== 'you' && member.friend_id === 'you') {
            // You owe the payer
            youOwe += member.share_amount;
          }
        }
      });
    });

    return { totalYouAreOwed: owedToYou, totalYouOwe: youOwe };
  }, [splits]);

  // Per-friend balance calculation
  const friendBalances = useMemo(() => {
    const map: Record<string, number> = {};
    friends.forEach((f) => (map[f.id] = 0));

    splits.forEach((split) => {
      split.members.forEach((member) => {
        if (!member.is_settled) {
          if (split.paid_by === 'you' && member.friend_id !== 'you') {
            map[member.friend_id] = (map[member.friend_id] || 0) + member.share_amount;
          } else if (split.paid_by === member.friend_id && member.friend_id !== 'you') {
            // Friend paid, check if 'you' owe them
            const youMember = split.members.find((m) => m.friend_id === 'you');
            if (youMember && !youMember.is_settled) {
              map[split.paid_by] = (map[split.paid_by] || 0) - youMember.share_amount;
            }
          }
        }
      });
    });

    return map;
  }, [friends, splits]);

  // Filtered splits
  const filteredSplits = useMemo(() => {
    return splits.filter((split) => {
      if (categoryFilter === 'Food' && split.category !== 'Food') return false;
      if (categoryFilter === 'Study' && split.category !== 'Study') return false;
      if (categoryFilter === 'Other' && (split.category === 'Food' || split.category === 'Study'))
        return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = split.title.toLowerCase().includes(query);
        const matchesPayer = split.paid_by_name.toLowerCase().includes(query);
        const matchesNotes = split.notes?.toLowerCase().includes(query);
        if (!matchesTitle && !matchesPayer && !matchesNotes) return false;
      }

      return true;
    });
  }, [splits, categoryFilter, searchQuery]);

  return (
    <div className="space-y-6 pb-12 animate-fade-in relative z-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-accent-600 flex items-center justify-center text-white shadow-md shadow-brand-500/20">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Friends & Expense Split
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Split food treats, photocopy bills, and hostel dues with roommates.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsAddFriendOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 transition-all shadow-sm"
          >
            <UserPlus className="w-4 h-4 text-brand-500" />
            <span>Add Friend</span>
          </button>

          <button
            onClick={() => setIsAddSplitOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-md shadow-brand-500/25 active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Split New Bill</span>
          </button>
        </div>
      </div>

      {/* KPI Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          className="p-5 rounded-2xl border backdrop-blur-sm shadow-sm transition-all"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              You are Owed
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {currencySymbol}{totalYouAreOwed.toLocaleString('en-IN')}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Pending payments from friends for shared bills
          </p>
        </div>

        <div
          className="p-5 rounded-2xl border backdrop-blur-sm shadow-sm transition-all"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              You Owe
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {currencySymbol}{totalYouOwe.toLocaleString('en-IN')}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Your unpaid share in friends&apos; paid expenses
          </p>
        </div>

        <div
          className="p-5 rounded-2xl border backdrop-blur-sm shadow-sm transition-all"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
              Friends In Group
            </span>
            <div className="w-8 h-8 rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {friends.length} Roommates & Friends
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {splits.length} split expenses logged total
          </p>
        </div>
      </div>

      {/* Friends Roster Horizontal Scroller */}
      <div
        className="p-5 rounded-2xl border backdrop-blur-sm shadow-sm transition-all"
        style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-brand-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Roommates & Campus Friends
            </h2>
          </div>
          <button
            onClick={() => setIsAddFriendOpen(true)}
            className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Friend
          </button>
        </div>

        {friends.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">
            No friends added yet. Click &quot;Add Friend&quot; to start splitting hostel & food expenses!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {friends.map((friend) => {
              const balance = friendBalances[friend.id] || 0;
              return (
                <div
                  key={friend.id}
                  className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-white/50 dark:bg-slate-900/50 flex items-center justify-between gap-3 group hover:border-brand-500/40 transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-sm"
                      style={{ backgroundColor: friend.avatar_color || '#6366f1' }}
                    >
                      {friend.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {friend.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                        <Building2 className="w-3 h-3 shrink-0" />
                        <span>{friend.room_or_pg || 'Hostel'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {balance > 0 ? (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        Owes {currencySymbol}{balance}
                      </span>
                    ) : balance < 0 ? (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                        You owe {currencySymbol}{Math.abs(balance)}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">Settled</span>
                    )}

                    <div className="mt-1 flex items-center justify-end gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                      {friend.upi_id && (
                        <button
                          onClick={() => handleCopyUpi(friend.upi_id!)}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-brand-500"
                          title={`Copy UPI: ${friend.upi_id}`}
                        >
                          {copiedUpi === friend.upi_id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteFriend(friend.id, friend.name)}
                        className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-400 hover:text-rose-500"
                        title="Remove Friend"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Filter and Category Presets (Food & Study) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setCategoryFilter('All')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              categoryFilter === 'All'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            All Splits
          </button>
          <button
            onClick={() => setCategoryFilter('Food')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              categoryFilter === 'Food'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'bg-white/70 dark:bg-slate-800/70 text-orange-600 dark:text-orange-400 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" />
            <span>Food & Mess Splits</span>
          </button>
          <button
            onClick={() => setCategoryFilter('Study')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              categoryFilter === 'Study'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white/70 dark:bg-slate-800/70 text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Study & Photocopy Splits</span>
          </button>
          <button
            onClick={() => setCategoryFilter('Other')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              categoryFilter === 'Other'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'bg-white/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Room & Others
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search split, friend or notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
      </div>

      {/* Split Expenses List */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading splits...</div>
        ) : filteredSplits.length === 0 ? (
          <div
            className="p-12 text-center rounded-2xl border backdrop-blur-sm"
            style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
          >
            <Receipt className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-700 mb-3" />
            <h3 className="font-semibold text-slate-800 dark:text-slate-200">No Split Expenses Found</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Tap &quot;Split New Bill&quot; above to upload your bill receipt and divide food or study costs among roommates.
            </p>
          </div>
        ) : (
          filteredSplits.map((split) => {
            const isPayerYou = split.paid_by === 'you';
            return (
              <div
                key={split.id}
                className="p-4 sm:p-5 rounded-2xl border backdrop-blur-sm shadow-sm transition-all hover:border-brand-500/40"
                style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-white font-bold shadow-sm ${
                        split.category === 'Food'
                          ? 'bg-gradient-to-tr from-orange-500 to-amber-500'
                          : split.category === 'Study'
                          ? 'bg-gradient-to-tr from-indigo-500 to-blue-500'
                          : 'bg-gradient-to-tr from-brand-600 to-accent-600'
                      }`}
                    >
                      {split.category === 'Food' ? (
                        <Utensils className="w-5 h-5" />
                      ) : split.category === 'Study' ? (
                        <BookOpen className="w-5 h-5" />
                      ) : (
                        <Receipt className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-base text-slate-900 dark:text-white">
                          {split.title}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {split.category}
                        </span>
                      </div>

                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                        <span>Paid by <strong className="text-slate-700 dark:text-slate-200">{isPayerYou ? 'You' : split.paid_by_name}</strong></span>
                        <span>•</span>
                        <span>{parseLocalDate(split.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                        {split.notes && (
                          <>
                            <span>•</span>
                            <span className="italic text-slate-400 truncate max-w-xs">{split.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right side: Amount and receipt thumbnail */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    {split.receipt_url &&
                      (split.receipt_url.startsWith('data:image/') ||
                        split.receipt_url.startsWith('https://')) && (
                      <button
                        onClick={() => setSelectedReceipt(split.receipt_url!)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-brand-500/30 bg-brand-500/10 text-brand-600 dark:text-brand-400 hover:bg-brand-500/20 text-xs font-semibold transition-colors"
                        title="View Uploaded Bill / Receipt"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>View Bill</span>
                      </button>
                    )}

                    <div className="text-right">
                      <div className="text-lg font-bold text-slate-900 dark:text-white">
                        {currencySymbol}{split.total_amount.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {split.members.length} shares ({currencySymbol}{split.members[0]?.share_amount}/each)
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteSplit(split.id, split.title)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                      title="Delete Split Record"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Member split breakdown chips */}
                <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800/60 flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-medium text-slate-400">Shares:</span>
                  {split.members.map((member) => (
                    <button
                      key={member.friend_id}
                      onClick={() => handleToggleSettle(split.id, member.friend_id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                        member.is_settled
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20'
                      }`}
                      title={`Click to mark ${member.is_settled ? 'unsettled' : 'settled'}`}
                    >
                      {member.is_settled ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                      )}
                      <span>
                        {member.friend_name}: {currencySymbol}{member.share_amount}
                      </span>
                      <span className="text-[10px] opacity-75">
                        {member.is_settled ? '(Paid)' : '(Unsettled - click)'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* =========================================================================
         MODAL 1: ADD FRIEND
         ========================================================================= */}
      {isAddFriendOpen && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div
            className="w-full max-w-md rounded-2xl border shadow-2xl p-6 transition-all my-auto max-h-[90vh] overflow-y-auto"
            style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-brand-500" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Add Roommate / Friend</h3>
              </div>
              <button
                onClick={() => setIsAddFriendOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddFriendSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                  Friend&apos;s Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Aarav Sharma"
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                  Hostel Room / PG Address
                </label>
                <input
                  type="text"
                  placeholder="e.g. Room 204 or Green PG Flat 3B"
                  value={friendRoom}
                  onChange={(e) => setFriendRoom(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                  UPI ID (For Easy Settlement)
                </label>
                <input
                  type="text"
                  placeholder="e.g. aarav@okaxis or 9876543210@paytm"
                  value={friendUpi}
                  onChange={(e) => setFriendUpi(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                  Avatar Color
                </label>
                <div className="flex items-center gap-2">
                  {['#6366f1', '#3b82f6', '#10b981', '#f97316', '#ec4899', '#8b5cf6'].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setFriendColor(col)}
                      className={`w-7 h-7 rounded-full transition-transform ${
                        friendColor === col ? 'scale-125 ring-2 ring-brand-500 ring-offset-2' : ''
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddFriendOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold rounded-xl text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-md shadow-brand-500/25"
                >
                  Save Friend
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
         MODAL 2: SPLIT NEW EXPENSE / BILL
         ========================================================================= */}
      {isAddSplitOpen && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div
            className="w-full max-w-lg rounded-2xl border shadow-2xl p-6 transition-all my-auto max-h-[90vh] overflow-y-auto"
            style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-brand-500" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Split Expense with Friends
                </h3>
              </div>
              <button
                onClick={() => setIsAddSplitOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSplitSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                  What was this for? *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Swiggy Biryani Feast, GATE Notes Photocopy, Wi-Fi"
                  value={splitTitle}
                  onChange={(e) => setSplitTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                    Total Amount ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    placeholder="e.g. 480"
                    value={splitAmount}
                    onChange={(e) => setSplitAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                    Category *
                  </label>
                  <select
                    value={splitCategory}
                    onChange={(e) => setSplitCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat} {cat === 'Food' ? '🍕' : cat === 'Study' ? '📚' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                  Who Paid the Bill?
                </label>
                <select
                  value={splitPaidBy}
                  onChange={(e) => setSplitPaidBy(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="you">You (Paid by Me)</option>
                  {friends.map((friend) => (
                    <option key={friend.id} value={friend.id}>
                      {friend.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Upload Bill / Receipt */}
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                  Upload Bill / Receipt Image
                </label>
                {receiptBase64 ? (
                  <div className="relative rounded-xl border border-brand-500/30 overflow-hidden bg-slate-100 dark:bg-slate-900 p-2 flex items-center justify-between">
                    <img
                      src={receiptBase64}
                      alt="Uploaded receipt"
                      className="w-16 h-16 object-cover rounded-lg border"
                    />
                    <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                      Receipt attached ready to save
                    </div>
                    <button
                      type="button"
                      onClick={() => setReceiptBase64(null)}
                      className="p-1 rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer hover:border-brand-500 transition-colors bg-slate-50/50 dark:bg-slate-900/50">
                    <UploadCloud className="w-7 h-7 text-brand-500 mb-1" />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Upload canteen / photocopy receipt
                    </span>
                    <span className="text-[10px] text-slate-400">PNG, JPG, or WebP up to 4MB</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleReceiptFileChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Split Members Selection & Live Math */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Split Equally Between:
                  </label>
                  {splitAmount && selectedFriendIds.length > 0 && (
                    <span className="text-xs font-bold text-brand-600 dark:text-brand-400">
                      {currencySymbol}{(parseFloat(splitAmount) / selectedFriendIds.length).toFixed(1)} / person
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 max-h-36 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50">
                  {/* You */}
                  <label className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedFriendIds.includes('you')}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedFriendIds([...selectedFriendIds, 'you']);
                          else setSelectedFriendIds(selectedFriendIds.filter((id) => id !== 'you'));
                        }}
                        className="rounded text-brand-600 focus:ring-brand-500"
                      />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        You (Me)
                      </span>
                    </div>
                  </label>

                  {/* Friends */}
                  {friends.map((friend) => (
                    <label
                      key={friend.id}
                      className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedFriendIds.includes(friend.id)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedFriendIds([...selectedFriendIds, friend.id]);
                            else setSelectedFriendIds(selectedFriendIds.filter((id) => id !== friend.id));
                          }}
                          className="rounded text-brand-600 focus:ring-brand-500"
                        />
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {friend.name}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400">{friend.room_or_pg}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                  Optional Note
                </label>
                <input
                  type="text"
                  placeholder="e.g. 4 samosas + tea + photocopies"
                  value={splitNotes}
                  onChange={(e) => setSplitNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddSplitOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold rounded-xl text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-md shadow-brand-500/25"
                >
                  Create Split & Divide
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
         MODAL 3: FULLSCREEN RECEIPT VIEWER LIGHTBOX
         ========================================================================= */}
      {selectedReceipt && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="relative max-w-xl w-full bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-brand-500" />
                Uploaded Bill / Receipt
              </span>
              <button
                onClick={() => setSelectedReceipt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-3 flex items-center justify-center overflow-auto max-h-[70vh]">
              <img
                src={selectedReceipt}
                alt="Bill Receipt"
                className="max-h-[65vh] w-auto object-contain rounded-lg shadow-sm"
              />
            </div>
          </div>
        </div>,
        document.body
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title={confirmDelete?.kind === 'friend' ? 'Remove Friend?' : 'Delete Split Record?'}
        message={`Are you sure you want to remove "${confirmDelete?.label || ''}"?`}
        confirmLabel={confirmDelete?.kind === 'friend' ? 'Remove Friend' : 'Delete Split'}
        isLoading={isDeletingConfirm}
        onConfirm={handleConfirmDeleteAction}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};
