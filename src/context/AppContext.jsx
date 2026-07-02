

import React, {
  createContext, useContext, useState,
  useCallback, useEffect, useRef, useMemo,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  authAPI, groupsAPI, expensesAPI, settlementsAPI, recurringAPI, notificationsAPI,
  getToken, setToken, clearToken,
  getStoredUser, setStoredUser, clearStoredUser,
} from '../utils/api';
import { Capacitor } from '@capacitor/core';
import { computeInsights } from '../utils/insights';
import { computeGroupHealth } from '../utils/healthScore';

const AppContext = createContext(null);


function normaliseGroup(g) {
  return {
    ...g,
    inviteCode: g.invite_code ?? g.inviteCode,
  };
}


function normaliseExpense(e) {
  return {
    ...e,
    paidBy: e.paid_by?.name ?? e.paidBy,
    splitType: e.split_type ?? e.splitType,
    groupId: e.group_id ?? e.groupId,
    createdAt: e.created_at ?? e.createdAt,
    isSettlement: false,
  };
}

function normaliseDebt(d) {
  return {
    from: d.from_user?.name ?? d.from,
    to:   d.to_user?.name   ?? d.to,
    from_user: d.from_user,
    to_user:   d.to_user,
    amount: d.amount,
    upi_link: d.upi_link,
    status: d.status ?? 'pending',
    created_at: d.created_at ?? null,
    days_pending: d.days_pending ?? 0,
  };
}


export function AppProvider({ children }) {
  const [currentUser, setCurrentUserState] = useState(() => getStoredUser());
  const [token, setTokenState]             = useState(() => getToken());

  const initPushNotifications = useCallback(async () => {
  }, []);

  useEffect(() => {
    if (currentUser) {
      initPushNotifications();
    }
  }, [currentUser, initPushNotifications]);

  const [groups, setGroups]       = useState([]);
  const [loading, setLoading]     = useState(false);
  const [apiError, setApiError]   = useState(null);

  const expenseCache  = useRef({});
  const debtCache     = useRef({});
  const activityCache = useRef({});
  const recurringCache = useRef({});
  const settlementCache = useRef({});

  const [aiOpen, setAiOpen] = useState(false);

  const [cacheTick, setCacheTick] = useState(0);
  const bumpCache = useCallback(() => setCacheTick((n) => n + 1), []);

  useEffect(() => {
    if (token && currentUser) {
      refreshGroups();
    }
  }, [token]);

  const pollingRef = useRef(null);
  const activeGroupIdRef = useRef(null); // track which group is currently viewed

  const refreshAll = useCallback(async () => {
    if (!getToken()) return;
    try {
      const { data } = await groupsAPI.list();
      setGroups(data.map(normaliseGroup));
      const gid = activeGroupIdRef.current;
      if (gid) {
        const [expRes] = await Promise.all([
          expensesAPI.list(gid)
            .then(res => ({ status: 'fulfilled', value: res }))
            .catch(err => ({ status: 'rejected', reason: err })),
          groupsAPI.balances(gid)
            .then(res => ({ status: 'fulfilled', value: res }))
            .catch(err => ({ status: 'rejected', reason: err })),
        ]);
        if (expRes.status === 'fulfilled') {
          expenseCache.current[gid] = expRes.value.data.map(normaliseExpense);
          bumpCache();
        }
      }
    } catch (_) {
    }
  }, [bumpCache]);

  useEffect(() => {
    if (!token || !currentUser) {
      clearInterval(pollingRef.current);
      return;
    }
    pollingRef.current = setInterval(() => {
      refreshAll();
    }, 30000);
    return () => clearInterval(pollingRef.current);
  }, [token, currentUser, refreshAll]);


  const refreshGroups = useCallback(async () => {
    if (!getToken()) return;
    try {
      const { data } = await groupsAPI.list();
      setGroups(data.map(normaliseGroup));
    } catch (err) {
      setApiError(err.message);
    }
  }, []);


  /**
   * login(name, phone) — tries /auth/login, falls back to /auth/register
   * on 401. Returns the user object on success, throws on failure.
   */
  const login = useCallback(async (name, phone, upiId) => {
    setLoading(true);
    setApiError(null);
    try {
      let res;
      try {
        res = await authAPI.login(name, phone);
      } catch (err) {
        if (err.message?.toLowerCase().includes('no account') ||
            err.message?.toLowerCase().includes('not found')) {
          res = await authAPI.register(name, phone, upiId);
        } else {
          throw err;
        }
      }
      const { access_token, user } = res.data;
      setToken(access_token);
      setStoredUser(user);
      setTokenState(access_token);
      setCurrentUserState(user);
      await refreshGroups();
      return user;
    } catch (err) {
      setApiError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [refreshGroups]);

  const logout = useCallback(() => {
    clearToken();
    clearStoredUser();
    setTokenState(null);
    setCurrentUserState(null);
    setGroups([]);
    expenseCache.current  = {};
    debtCache.current     = {};
    activityCache.current = {};
    recurringCache.current = {};
    settlementCache.current = {};
    setAiOpen(false);
  }, []);

  const updateUpi = useCallback(async (newUpi) => {
    setLoading(true);
    setApiError(null);
    try {
      const { data } = await authAPI.updateUpi(newUpi);
      setStoredUser(data);
      setCurrentUserState(data);
      await refreshGroups();
      return data;
    } catch (err) {
      setApiError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [refreshGroups]);


  const createGroup = useCallback(async (nameOrObj, membersList, budgetVal = null) => {
    setLoading(true);
    try {
      let name = nameOrObj;
      let members = membersList || [];
      let budget = budgetVal;

      if (nameOrObj && typeof nameOrObj === 'object') {
        name = nameOrObj.name;
        members = nameOrObj.members || [];
        budget = nameOrObj.budget || nameOrObj.budget_limit || null;
      }

      const memberRefs = members
        .filter(Boolean)
        .map((m) => {
          if (typeof m === 'string') {
            return { userId: `local-${m}`, name: m, upi_id: `${m.toLowerCase()}@upi` };
          }
          return {
            userId: m.userId || `local-${m.name}`,
            name: m.name,
            upi_id: m.upi_id || `${m.name.toLowerCase().replace(/[^a-z0-9]/g, '')}@upi`,
            phone: m.phone || null
          };
        });
      const { data } = await groupsAPI.create({ name, members: memberRefs, budget });
      const group = normaliseGroup(data);
      setGroups((prev) => [...prev, group]);
      return group;
    } catch (err) {
      setApiError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const joinGroup = useCallback(async (inviteCode) => {
    setLoading(true);
    try {
      const { data } = await groupsAPI.join(inviteCode.toUpperCase());
      const group = normaliseGroup(data);
      setGroups((prev) => {
        const exists = prev.find((g) => g.id === group.id);
        return exists ? prev.map((g) => g.id === group.id ? group : g) : [...prev, group];
      });
      return group;
    } catch (err) {
      setApiError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteGroup = useCallback(async (groupId) => {
    setLoading(true);
    setApiError(null);
    try {
      await groupsAPI.delete(groupId);
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      delete expenseCache.current[groupId];
      delete debtCache.current[groupId];
      delete activityCache.current[groupId];
      delete recurringCache.current[groupId];
      delete settlementCache.current[groupId];
      bumpCache();
    } catch (err) {
      setApiError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [bumpCache]);


  const fetchGroupExpenses = useCallback(async (groupId) => {
    try {
      const { data } = await expensesAPI.list(groupId);
      expenseCache.current[groupId] = data.map(normaliseExpense);
      bumpCache();
    } catch (err) {
      setApiError(err.message);
    }
  }, [bumpCache]);

  const getGroupExpenses = useCallback((groupId) => {
    return expenseCache.current[groupId] || [];
  }, [cacheTick]); // eslint-disable-line react-hooks/exhaustive-deps


  const fetchSimplifiedDebts = useCallback(async (groupId) => {
    try {
      const { data } = await groupsAPI.balances(groupId);
      debtCache.current[groupId] = data.map(normaliseDebt);
      bumpCache();
    } catch (err) {
      setApiError(err.message);
    }
  }, [bumpCache]);

  const getSimplifiedDebts = useCallback((groupId) => {
    return debtCache.current[groupId] || [];
  }, [cacheTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const addExpense = useCallback(async (groupId, expenseData) => {
    const tempId = `temp-${Date.now()}`;
    const user = getStoredUser();
    const group = groups.find((g) => g.id === groupId);
    const members = group?.members || [];

    const paidByMember = members.find((m) => m.name === expenseData.paidBy)
      || { userId: `local-${expenseData.paidBy}`, name: expenseData.paidBy, upi_id: `${expenseData.paidBy?.toLowerCase()}@upi` };
    const paid_by = {
      userId: paidByMember.userId || `local-${expenseData.paidBy}`,
      name:   expenseData.paidBy,
      upi_id: paidByMember.upi_id || `${expenseData.paidBy?.toLowerCase()}@upi`,
    };

    let splitsArray = [];
    if (Array.isArray(expenseData.splits)) {
      const total = expenseData.amount;
      const len = expenseData.splits.length;
      let sum = 0;
      const roundedList = expenseData.splits.map((s) => {
        const rounded = Math.round(Number(s.amount) * 100) / 100;
        sum += rounded;
        return { ...s, amount: rounded };
      });
      const diff = Math.round((total - sum) * 100) / 100;
      if (Math.abs(diff) > 0.001 && len > 0) {
        roundedList[0].amount = Math.round((roundedList[0].amount + diff) * 100) / 100;
      }
      splitsArray = roundedList;
    } else if (expenseData.splits && typeof expenseData.splits === 'object') {
      const total = expenseData.amount;
      const entries = Object.entries(expenseData.splits);
      const len = entries.length;
      
      let sum = 0;
      const roundedList = entries.map(([name, amount], idx) => {
        const rounded = Math.round(Number(amount) * 100) / 100;
        sum += rounded;
        return { name, amount: rounded };
      });
      
      const diff = Math.round((total - sum) * 100) / 100;
      if (Math.abs(diff) > 0.001 && len > 0) {
        roundedList[0].amount = Math.round((roundedList[0].amount + diff) * 100) / 100;
      }
      
      splitsArray = roundedList.map(({ name, amount }) => {
        const member = members.find((m) => m.name === name);
        return {
          userId: member?.userId || `local-${name}`,
          name,
          amount,
        };
      });
    }

    const payload = {
      group_id:    groupId,
      description: expenseData.description,
      amount:      expenseData.amount,
      category:    expenseData.category || 'other',
      paid_by,
      split_type:  expenseData.splitType || expenseData.split_type || 'equal',
      splits:      splitsArray,
      date:        expenseData.date || new Date().toISOString(),
    };

    const tempExpense = {
      id: tempId,
      description: payload.description,
      amount:      payload.amount,
      category:    payload.category,
      paidBy:      payload.paid_by.name,
      paid_by:     payload.paid_by,
      splits:      payload.splits,
      date:        payload.date,
      isOptimistic: true,
    };

    if (!expenseCache.current[groupId]) {
      expenseCache.current[groupId] = [];
    }
    expenseCache.current[groupId] = [tempExpense, ...expenseCache.current[groupId]];
    bumpCache();

    try {
      const { data } = await expensesAPI.create(payload);
      const realExpense = normaliseExpense(data);

      if (expenseCache.current[groupId]) {
        expenseCache.current[groupId] = expenseCache.current[groupId].map(
          (e) => e.id === tempId ? realExpense : e
        );
      }

      delete debtCache.current[groupId];
      delete activityCache.current[groupId];
      fetchGroupExpenses(groupId).catch(() => {});
      fetchSimplifiedDebts(groupId).catch(() => {});
      refreshGroups().catch(() => {});
      bumpCache();

      return realExpense;
    } catch (err) {
      if (expenseCache.current[groupId]) {
        expenseCache.current[groupId] = expenseCache.current[groupId].filter(
          (e) => e.id !== tempId
        );
      }
      bumpCache();
      setApiError(err.message);
      throw err;
    }
  }, [groups, fetchGroupExpenses, fetchSimplifiedDebts, refreshGroups, bumpCache]);


  const settleDebt = useCallback(async (groupId, from, to, amount, debtObj) => {
    setLoading(true);
    try {
      const group = groups.find((g) => g.id === groupId);
      const members = group?.members || [];

      const findMember = (name) =>
        members.find((m) => m.name === name)
        || { userId: `local-${name}`, name, upi_id: `${name?.toLowerCase()}@upi` };

      const fromM = findMember(from);
      const toM   = findMember(to);

      const { data: settlement } = await settlementsAPI.create({
        group_id: groupId,
        from_user: { userId: fromM.userId, name: from, upi_id: fromM.upi_id },
        to_user:   { userId: toM.userId,   name: to,   upi_id: toM.upi_id },
        amount,
      });
      await settlementsAPI.confirm(settlement.id);

      delete debtCache.current[groupId];
      delete activityCache.current[groupId];
      await fetchGroupExpenses(groupId);
      await fetchSimplifiedDebts(groupId);
      await fetchSettlements(groupId);
      await refreshGroups();
      bumpCache();
    } catch (err) {
      setApiError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [groups, fetchGroupExpenses, fetchSimplifiedDebts, refreshGroups, bumpCache]);


  const fetchActivity = useCallback(async (groupId) => {
    try {
      const { data } = await groupsAPI.activity(groupId);
      activityCache.current[groupId] = data;
      bumpCache();
    } catch (err) {
      setApiError(err.message);
    }
  }, [bumpCache]);

  const getActivity = useCallback((groupId) => {
    return activityCache.current[groupId] || [];
  }, [cacheTick]); // eslint-disable-line react-hooks/exhaustive-deps


  const fetchRecurring = useCallback(async (groupId) => {
    try {
      const { data } = await recurringAPI.list(groupId);
      recurringCache.current[groupId] = data;
      bumpCache();
    } catch (err) {
      setApiError(err.message);
    }
  }, [bumpCache]);

  const fetchSettlements = useCallback(async (groupId) => {
    try {
      const { data } = await settlementsAPI.list(groupId);
      settlementCache.current[groupId] = data;
      bumpCache();
    } catch (err) {
      setApiError(err.message);
    }
  }, [bumpCache]);

  const getRecurring = useCallback((groupId) => {
    return recurringCache.current[groupId] || [];
  }, [cacheTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const addRecurring = useCallback(async (groupId, data) => {
    setLoading(true);
    try {
      const group = groups.find((g) => g.id === groupId);
      const members = group?.members || [];

      const paidByMember = members.find((m) => m.name === data.paidBy)
        || { userId: `local-${data.paidBy}`, name: data.paidBy, upi_id: `${data.paidBy?.toLowerCase()}@upi` };

      let splits = data.splits;
      if (!splits) {
        splits = (data.members || members).map((m) => ({
          userId: m.userId || `local-${m.name || m}`,
          name:   m.name   || m,
          amount: data.amount / (data.members?.length || members.length || 1),
        }));
      }

      const payload = {
        group_id:    groupId,
        description: data.description,
        amount:      data.amount,
        category:    data.category,
        paid_by:     { userId: paidByMember.userId, name: data.paidBy || paidByMember.name, upi_id: paidByMember.upi_id },
        split_type:  data.split_type || 'equal',
        splits,
        frequency:   data.frequency?.toLowerCase() || 'monthly',
        status:      data.status || 'active',
        start_date:  data.start_date || null,
        end_date:    data.end_date || null,
        custom_days: data.custom_days || null,
      };

      const { data: created } = await recurringAPI.create(payload);
      recurringCache.current[groupId] = [
        ...(recurringCache.current[groupId] || []),
        created,
      ];
      bumpCache();
      return created;
    } catch (err) {
      setApiError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [groups, bumpCache]);

  useEffect(() => {
    if (groups.length > 0) {
      groups.forEach((g) => {
        fetchGroupExpenses(g.id);
        fetchRecurring(g.id);
        fetchSettlements(g.id);
      });
    }
  }, [groups, fetchGroupExpenses, fetchRecurring, fetchSettlements]);

  useEffect(() => {
    if (groups.length > 0) {
      const allLoaded = groups.every(g => recurringCache.current[g.id] !== undefined);
      if (allLoaded) {
        const allRec = groups.flatMap(g => recurringCache.current[g.id] || []);
        if (allRec.length > 0) {
          import('../utils/recurringEngine').then(({ checkAndTriggerRecurring }) => {
            const refreshAll = async () => {
              for (const g of groups) {
                await fetchGroupExpenses(g.id);
                await fetchRecurring(g.id);
              }
            };
            checkAndTriggerRecurring(allRec, refreshAll);
          });
        }
      }
    }
  }, [groups, cacheTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const allExpenses = {};
  groups.forEach((g) => {
    allExpenses[g.id] = expenseCache.current[g.id] || [];
  });

  const insights = React.useMemo(() => {
    const flatExpenses = Object.values(allExpenses).flat();
    const flatRecurring = groups.flatMap(g => recurringCache.current[g.id] || []);
    return computeInsights(flatExpenses, groups, currentUser, flatRecurring);
  }, [allExpenses, groups, currentUser, cacheTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const getGroupHealthScore = useCallback((groupId) => {
    const group = groups.find(g => g.id === groupId);
    const expenses = expenseCache.current[groupId] || [];
    const debts = debtCache.current[groupId] || [];
    const recurring = recurringCache.current[groupId] || [];
    return computeGroupHealth(group, expenses, debts, recurring);
  }, [groups, cacheTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const pendingSettlements = React.useMemo(() => {
    if (!currentUser) return [];
    const flat = Object.values(settlementCache.current).flat();
    return flat.filter(s => s && s.status === 'pending' && s.to_user?.userId === currentUser.id);
  }, [groups, cacheTick, currentUser]);

  const recurringExpenses = React.useMemo(() => {
    return groups.flatMap(g => recurringCache.current[g.id] || []);
  }, [groups, cacheTick]);

  const [backendNotifications, setBackendNotifications] = useState([]);

  const fetchNotifications = useCallback(async () => {
    if (!getToken()) return;
    try {
      const { data } = await notificationsAPI.list();
      setBackendNotifications(data || []);
    } catch (_) {
    }
  }, []);

  useEffect(() => {
    if (!token || !currentUser) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, [token, currentUser, fetchNotifications]);

  const markNotificationRead = useCallback(async (notifId) => {
    try {
      await notificationsAPI.markRead(notifId);
      setBackendNotifications(prev =>
        prev.map(n => n.id === notifId ? { ...n, read: true } : n)
      );
    } catch (_) {}
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await notificationsAPI.markAllRead();
      setBackendNotifications(prev => prev.map(n => ({ ...n, read: true })));
    } catch (_) {}
  }, []);


  const addReaction = useCallback(async (expenseId, emoji, groupId) => {
    try {
      const { data } = await expensesAPI.react(expenseId, emoji);
      if (groupId && expenseCache.current[groupId]) {
        expenseCache.current[groupId] = expenseCache.current[groupId].map(e =>
          e.id === expenseId ? { ...e, reactions: data.reactions } : e
        );
        bumpCache();
      }
      return data.reactions;
    } catch (err) {
      console.warn('Reaction failed:', err.message);
      return null;
    }
  }, [bumpCache]);

  const value = {
    currentUser,
    token,
    loading,
    apiError,
    login,
    logout,
    updateUpi,

    groups,
    refreshGroups,
    refreshAll,
    setActiveGroupId: (id) => { activeGroupIdRef.current = id; },
    createGroup,
    joinGroup,
    deleteGroup,

    allExpenses,
    getGroupExpenses,
    fetchGroupExpenses,
    addExpense,

    getSimplifiedDebts,
    fetchSimplifiedDebts,

    settleDebt,
    pendingSettlements,
    recurringExpenses,

    getActivity,
    fetchActivity,

    getRecurring,
    fetchRecurring,
    addRecurring,

    insights,
    getGroupHealthScore,

    aiOpen,
    setAiOpen,

    addReaction,

    backendNotifications,
    fetchNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
