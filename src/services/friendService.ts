import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Friend, SplitExpense } from '../types';

const DEMO_FRIENDS_KEY = 'pocketpilot_demo_friends';
const DEMO_SPLITS_KEY = 'pocketpilot_demo_splits';

function isLocalUser(userId?: string): boolean {
  if (!userId) return true;
  return !isSupabaseConfigured() || userId === 'demo-student-user' || userId.startsWith('local_');
}

function getFriendsStorageKey(userId: string): string {
  return userId === 'demo-student-user' ? DEMO_FRIENDS_KEY : `pocketpilot_friends_${userId}`;
}

function getSplitsStorageKey(userId: string): string {
  return userId === 'demo-student-user' ? DEMO_SPLITS_KEY : `pocketpilot_splits_${userId}`;
}

// SVG Bill / Receipt placeholders for realistic demo seed
const RAW_FOOD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500" fill="#f8fafc">
  <rect width="400" height="500" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
  <rect x="20" y="20" width="360" height="50" rx="10" fill="#fef3c7"/>
  <text x="200" y="48" font-family="system-ui, sans-serif" font-size="18" font-weight="bold" fill="#b45309" text-anchor="middle">HOTEL PARADISE BIRYANI</text>
  <text x="200" y="62" font-family="system-ui, sans-serif" font-size="10" fill="#78350f" text-anchor="middle">College Road, Hostel Gate No. 2</text>
  
  <line x1="30" y1="90" x2="370" y2="90" stroke="#cbd5e1" stroke-dasharray="4"/>
  
  <text x="40" y="125" font-family="system-ui, sans-serif" font-size="13" fill="#334155">2x Chicken Dum Biryani</text>
  <text x="360" y="125" font-family="system-ui, sans-serif" font-size="13" fill="#0f172a" font-weight="bold" text-anchor="end">₹440</text>
  
  <text x="40" y="155" font-family="system-ui, sans-serif" font-size="13" fill="#334155">1x Paneer Butter Masala</text>
  <text x="360" y="155" font-family="system-ui, sans-serif" font-size="13" fill="#0f172a" font-weight="bold" text-anchor="end">₹220</text>
  
  <text x="40" y="185" font-family="system-ui, sans-serif" font-size="13" fill="#334155">4x Butter Tandoori Naan</text>
  <text x="360" y="185" font-family="system-ui, sans-serif" font-size="13" fill="#0f172a" font-weight="bold" text-anchor="end">₹120</text>
  
  <text x="40" y="215" font-family="system-ui, sans-serif" font-size="13" fill="#334155">Delivery &amp; Packaging</text>
  <text x="360" y="215" font-family="system-ui, sans-serif" font-size="13" fill="#0f172a" font-weight="bold" text-anchor="end">₹60</text>
  
  <text x="40" y="245" font-family="system-ui, sans-serif" font-size="13" fill="#16a34a" font-weight="bold">Hostel Promo Discount (-₹200)</text>
  <text x="360" y="245" font-family="system-ui, sans-serif" font-size="13" fill="#16a34a" font-weight="bold" text-anchor="end">-₹200</text>
  
  <line x1="30" y1="275" x2="370" y2="275" stroke="#0f172a" stroke-width="1.5"/>
  <text x="40" y="310" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" fill="#0f172a">TOTAL BILLED</text>
  <text x="360" y="310" font-family="system-ui, sans-serif" font-size="20" font-weight="bold" fill="#0f172a" text-anchor="end">₹640.00</text>

  <rect x="30" y="340" width="340" height="70" rx="8" fill="#f1f5f9"/>
  <text x="45" y="365" font-family="system-ui, sans-serif" font-size="12" font-weight="bold" fill="#334155">Payment Breakdown (Split 4-ways):</text>
  <text x="45" y="385" font-family="system-ui, sans-serif" font-size="11" fill="#64748b">₹160 each among 4 roommates • Paid via UPI</text>

  <rect x="40" y="440" width="320" height="35" rx="6" fill="#ecfdf5" stroke="#a7f3d0"/>
  <text x="200" y="462" font-family="system-ui, sans-serif" font-size="12" fill="#059669" text-anchor="middle" font-weight="bold">PAID &amp; VERIFIED BILL RECEIPT</text>
</svg>`;

const RAW_STUDY_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500" fill="#f8fafc">
  <rect width="400" height="500" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
  <rect x="20" y="20" width="360" height="50" rx="10" fill="#e0e7ff"/>
  <text x="200" y="48" font-family="system-ui, sans-serif" font-size="18" font-weight="bold" fill="#3730a3" text-anchor="middle">SHARMA XEROX &amp; PRINT</text>
  <text x="200" y="62" font-family="system-ui, sans-serif" font-size="10" fill="#4338ca" text-anchor="middle">Opposite Engineering College Block C</text>
  
  <line x1="30" y1="90" x2="370" y2="90" stroke="#cbd5e1" stroke-dasharray="4"/>
  
  <text x="40" y="130" font-family="system-ui, sans-serif" font-size="13" fill="#334155">GATE Question Bank (240 pages)</text>
  <text x="360" y="130" font-family="system-ui, sans-serif" font-size="13" fill="#0f172a" font-weight="bold" text-anchor="end">₹240</text>
  
  <text x="40" y="165" font-family="system-ui, sans-serif" font-size="13" fill="#334155">Semester 5 Notes Spiral Binding (x3)</text>
  <text x="360" y="165" font-family="system-ui, sans-serif" font-size="13" fill="#0f172a" font-weight="bold" text-anchor="end">₹90</text>
  
  <text x="40" y="200" font-family="system-ui, sans-serif" font-size="13" fill="#334155">Lab Manual Graph &amp; File Sheets</text>
  <text x="360" y="200" font-family="system-ui, sans-serif" font-size="13" fill="#0f172a" font-weight="bold" text-anchor="end">₹30</text>
  
  <line x1="30" y1="240" x2="370" y2="240" stroke="#0f172a" stroke-width="1.5"/>
  <text x="40" y="275" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" fill="#0f172a">TOTAL STUDY EXPENSE</text>
  <text x="360" y="275" font-family="system-ui, sans-serif" font-size="20" font-weight="bold" fill="#0f172a" text-anchor="end">₹360.00</text>

  <rect x="30" y="320" width="340" height="70" rx="8" fill="#f1f5f9"/>
  <text x="45" y="345" font-family="system-ui, sans-serif" font-size="12" font-weight="bold" fill="#334155">Equal 3-Way Split (₹120 / student):</text>
  <text x="45" y="365" font-family="system-ui, sans-serif" font-size="11" fill="#64748b">Aarav Sharma, Rohan Patel &amp; You</text>

  <rect x="40" y="430" width="320" height="35" rx="6" fill="#eef2ff" stroke="#c7d2fe"/>
  <text x="200" y="452" font-family="system-ui, sans-serif" font-size="12" fill="#4338ca" text-anchor="middle" font-weight="bold">CAMPUS XEROX OFFICIAL RECEIPT</text>
</svg>`;

export const SAMPLE_FOOD_RECEIPT = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(RAW_FOOD_SVG)}`;
export const SAMPLE_STUDY_RECEIPT = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(RAW_STUDY_SVG)}`;

const INITIAL_DEMO_FRIENDS: Friend[] = [
  {
    id: 'friend-1',
    user_id: 'demo-user-id',
    name: 'Aarav Sharma',
    upi_id: 'aarav.sharma@okaxis',
    room_or_pg: 'Hostel Room 204',
    avatar_color: '#3b82f6',
    phone: '+91 98765 43210',
    created_at: new Date(Date.now() - 86400000 * 20).toISOString(),
  },
  {
    id: 'friend-2',
    user_id: 'demo-user-id',
    name: 'Priya Verma',
    upi_id: 'priya.v@oksbi',
    room_or_pg: 'Green PG Flat 3B',
    avatar_color: '#ec4899',
    phone: '+91 98123 45678',
    created_at: new Date(Date.now() - 86400000 * 15).toISOString(),
  },
  {
    id: 'friend-3',
    user_id: 'demo-user-id',
    name: 'Rohan Patel',
    upi_id: 'rohan.patel@paytm',
    room_or_pg: 'Hostel Room 204',
    avatar_color: '#10b981',
    phone: '+91 97234 56789',
    created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
  },
];

const INITIAL_DEMO_SPLITS: SplitExpense[] = [
  {
    id: 'split-1',
    user_id: 'demo-user-id',
    title: 'Late Night Biryani Feast',
    total_amount: 640,
    category: 'Food',
    paid_by: 'you',
    paid_by_name: 'You',
    date: new Date(Date.now() - 86400000 * 2).toISOString().slice(0, 10),
    receipt_url: SAMPLE_FOOD_RECEIPT,
    notes: 'Swiggy treat after end-sem exams with roommates',
    members: [
      { friend_id: 'you', friend_name: 'You', share_amount: 160, is_settled: true },
      { friend_id: 'friend-1', friend_name: 'Aarav Sharma', share_amount: 160, is_settled: true },
      { friend_id: 'friend-2', friend_name: 'Priya Verma', share_amount: 160, is_settled: false },
      { friend_id: 'friend-3', friend_name: 'Rohan Patel', share_amount: 160, is_settled: false },
    ],
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'split-2',
    user_id: 'demo-user-id',
    title: 'GATE & Semester Question Bank Photocopies',
    total_amount: 360,
    category: 'Study',
    paid_by: 'friend-1',
    paid_by_name: 'Aarav Sharma',
    date: new Date(Date.now() - 86400000 * 4).toISOString().slice(0, 10),
    receipt_url: SAMPLE_STUDY_RECEIPT,
    notes: 'Printed copies and spiral bound for 3 of us',
    members: [
      { friend_id: 'you', friend_name: 'You', share_amount: 120, is_settled: false },
      { friend_id: 'friend-1', friend_name: 'Aarav Sharma', share_amount: 120, is_settled: true },
      { friend_id: 'friend-3', friend_name: 'Rohan Patel', share_amount: 120, is_settled: true },
    ],
    created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
  },
  {
    id: 'split-3',
    user_id: 'demo-user-id',
    title: 'Canteen Chai & Samosa Evening',
    total_amount: 120,
    category: 'Food',
    paid_by: 'you',
    paid_by_name: 'You',
    date: new Date(Date.now() - 86400000 * 1).toISOString().slice(0, 10),
    notes: 'Snack break while studying in library',
    members: [
      { friend_id: 'you', friend_name: 'You', share_amount: 40, is_settled: true },
      { friend_id: 'friend-1', friend_name: 'Aarav Sharma', share_amount: 40, is_settled: false },
      { friend_id: 'friend-2', friend_name: 'Priya Verma', share_amount: 40, is_settled: false },
    ],
    created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
];

export const friendService = {
  // Fetch friends
  async getFriends(userId: string): Promise<Friend[]> {
    if (isLocalUser(userId)) {
      const key = getFriendsStorageKey(userId);
      const stored = localStorage.getItem(key);
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {
          // ignore
        }
      }
      if (userId === 'demo-student-user') {
        localStorage.setItem(key, JSON.stringify(INITIAL_DEMO_FRIENDS));
        return INITIAL_DEMO_FRIENDS;
      }
      localStorage.setItem(key, JSON.stringify([]));
      return [];
    }

    const { data, error } = await supabase
      .from('friends')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }
    return data || [];
  },

  // Add friend
  async addFriend(friend: Omit<Friend, 'id' | 'created_at'>): Promise<Friend> {
    const newFriend: Friend = {
      ...friend,
      id: 'friend_' + Math.random().toString(36).substring(2, 9),
      created_at: new Date().toISOString(),
    };

    if (isLocalUser(friend.user_id)) {
      const friends = await this.getFriends(friend.user_id);
      const updated = [newFriend, ...friends];
      localStorage.setItem(getFriendsStorageKey(friend.user_id), JSON.stringify(updated));
      return newFriend;
    }

    const { data, error } = await supabase
      .from('friends')
      .insert([friend])
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }
    return data;
  },

  // Delete friend
  async deleteFriend(friendId: string, userId: string): Promise<void> {
    if (isLocalUser(userId)) {
      const friends = await this.getFriends(userId);
      const updated = friends.filter((f) => f.id !== friendId);
      localStorage.setItem(getFriendsStorageKey(userId), JSON.stringify(updated));
      return;
    }

    const { error } = await supabase
      .from('friends')
      .delete()
      .eq('id', friendId)
      .eq('user_id', userId);
    if (error) {
      throw new Error(error.message);
    }
  },

  // Fetch split expenses
  async getSplitExpenses(userId: string): Promise<SplitExpense[]> {
    if (isLocalUser(userId)) {
      const key = getSplitsStorageKey(userId);
      const stored = localStorage.getItem(key);
      if (stored) {
        try {
          const parsed: SplitExpense[] = JSON.parse(stored);
          const sanitized = parsed.map((s) => {
            if (s.id === 'split-1') {
              return { ...s, receipt_url: SAMPLE_FOOD_RECEIPT };
            }
            if (s.id === 'split-2') {
              return { ...s, receipt_url: SAMPLE_STUDY_RECEIPT };
            }
            return s;
          });
          localStorage.setItem(key, JSON.stringify(sanitized));
          return sanitized;
        } catch {
          // ignore
        }
      }
      if (userId === 'demo-student-user') {
        localStorage.setItem(key, JSON.stringify(INITIAL_DEMO_SPLITS));
        return INITIAL_DEMO_SPLITS;
      }
      localStorage.setItem(key, JSON.stringify([]));
      return [];
    }

    const { data, error } = await supabase
      .from('split_expenses')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }
    return data || [];
  },

  // Add split expense
  async addSplitExpense(expense: Omit<SplitExpense, 'id' | 'created_at'>): Promise<SplitExpense> {
    const newSplit: SplitExpense = {
      ...expense,
      id: 'split_' + Math.random().toString(36).substring(2, 9),
      created_at: new Date().toISOString(),
    };

    if (isLocalUser(expense.user_id)) {
      const splits = await this.getSplitExpenses(expense.user_id);
      const updated = [newSplit, ...splits];
      localStorage.setItem(getSplitsStorageKey(expense.user_id), JSON.stringify(updated));
      return newSplit;
    }

    const { data, error } = await supabase
      .from('split_expenses')
      .insert([expense])
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }
    return data;
  },

  // Settle a member's share in a split expense
  async toggleSettleMember(splitId: string, memberFriendId: string, userId: string): Promise<SplitExpense[]> {
    const splits = await this.getSplitExpenses(userId);
    const updated = splits.map((split) => {
      if (split.id === splitId) {
        return {
          ...split,
          members: split.members.map((m) =>
            m.friend_id === memberFriendId ? { ...m, is_settled: !m.is_settled } : m
          ),
        };
      }
      return split;
    });

    if (isLocalUser(userId)) {
      localStorage.setItem(getSplitsStorageKey(userId), JSON.stringify(updated));
      return updated;
    }

    const target = updated.find((s) => s.id === splitId);
    if (target) {
      const { error } = await supabase
        .from('split_expenses')
        .update({ members: target.members })
        .eq('id', splitId)
        .eq('user_id', userId);
      if (error) {
        throw new Error(error.message);
      }
    }

    return updated;
  },

  // Delete split expense
  async deleteSplitExpense(splitId: string, userId: string): Promise<void> {
    if (isLocalUser(userId)) {
      const splits = await this.getSplitExpenses(userId);
      const updated = splits.filter((s) => s.id !== splitId);
      localStorage.setItem(getSplitsStorageKey(userId), JSON.stringify(updated));
      return;
    }

    const { error } = await supabase
      .from('split_expenses')
      .delete()
      .eq('id', splitId)
      .eq('user_id', userId);
    if (error) {
      throw new Error(error.message);
    }
  },
};
