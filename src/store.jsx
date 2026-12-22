import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { getSyncState, markSynced, subscribeSync, trackQueuedFromPreviousSession } from './lib/sync';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const snapOpts = { includeMetadataChanges: true };
const mapDocs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));

export const MEMBER_COLORS = ['#6366f1', '#f97316'];

export function AppProvider({ children }) {
  const [authUser, setAuthUser] = useState(undefined);
  const [userDoc, setUserDoc] = useState(undefined);
  const [household, setHousehold] = useState(undefined);
  const [items, setItems] = useState([]);
  const [stores, setStores] = useState([]);
  const [chores, setChores] = useState([]);
  const [activity, setActivity] = useState([]);
  const [togetherCats, setTogetherCats] = useState([]);
  const [ideas, setIdeas] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [todos, setTodos] = useState([]);
  const [debts, setDebts] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [mealPlan, setMealPlan] = useState([]);
  const [favoriteKinds, setFavoriteKinds] = useState([]);
  const [plants, setPlants] = useState([]);
  const [events, setEvents] = useState([]);
  const [myEvents, setMyEvents] = useState([]);
  const [trips, setTrips] = useState([]);
  const [tripItems, setTripItems] = useState([]);
  const [bills, setBills] = useState([]);
  const [watch, setWatch] = useState([]);
  const [notes, setNotes] = useState([]);
  const [mySchedule, setMySchedule] = useState(null);
  const [sharedSchedules, setSharedSchedules] = useState([]);
  const [loaded, setLoaded] = useState({});
  const [docPending, setDocPending] = useState({});
  const [fromCache, setFromCache] = useState(true);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [sync, setSync] = useState(getSyncState());

  useEffect(() => subscribeSync(setSync), []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => setAuthUser(u || null));
  }, []);

  useEffect(() => {
    if (!authUser) {
      setUserDoc(authUser === null ? null : undefined);
      return;
    }
    trackQueuedFromPreviousSession();
    return onSnapshot(
      doc(db, 'users', authUser.uid),
      snapOpts,
      (snap) => {
        if (!snap.exists() && snap.metadata.fromCache) return;
        setUserDoc(snap.exists() ? { id: snap.id, ...snap.data() } : null);
      },
      (err) => {
        console.error(err);
        setUserDoc(null);
      }
    );
  }, [authUser]);

  const hid = userDoc?.householdId || null;

  useEffect(() => {
    if (!hid) {
      setHousehold(userDoc === undefined ? undefined : null);
      setItems([]);
      setStores([]);
      setChores([]);
      setActivity([]);
      setTogetherCats([]);
      setIdeas([]);
      setFavorites([]);
      setTodos([]);
      setDebts([]);
      setRecipes([]);
      setMealPlan([]);
      setFavoriteKinds([]);
      setPlants([]);
      setEvents([]);
      setMyEvents([]);
      setTrips([]);
      setTripItems([]);
      setBills([]);
      setWatch([]);
      setNotes([]);
      setLoaded({});
      return;
    }
    const unsubs = [];
    unsubs.push(
      onSnapshot(
        doc(db, 'households', hid),
        snapOpts,
        (snap) => {
          if (!snap.exists() && snap.metadata.fromCache) return;
          setHousehold(snap.exists() ? { id: snap.id, ...snap.data() } : null);
          setFromCache(snap.metadata.fromCache);
          if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) markSynced();
        },
        (err) => {
          console.error(err);
          setHousehold(null);
        }
      )
    );
    const listen = (name, setter, q) =>
      onSnapshot(
        q,
        snapOpts,
        (snap) => {
          setter(mapDocs(snap));
          if (!snap.metadata.fromCache) setLoaded((p) => (p[name] ? p : { ...p, [name]: true }));
          const pending = snap.docs.filter((d) => d.metadata.hasPendingWrites).length;
          setDocPending((prev) => (prev[name] === pending ? prev : { ...prev, [name]: pending }));
        },
        (err) => console.error(name, err)
      );
    const base = (name) => collection(db, 'households', hid, name);
    unsubs.push(listen('items', setItems, base('items')));
    unsubs.push(listen('stores', setStores, query(base('stores'), orderBy('order'))));
    unsubs.push(listen('chores', setChores, base('chores')));
    unsubs.push(listen('activity', setActivity, query(base('activity'), orderBy('at', 'desc'), limit(1500))));
    unsubs.push(listen('togetherCategories', setTogetherCats, query(base('togetherCategories'), orderBy('order'))));
    unsubs.push(listen('togetherItems', setIdeas, base('togetherItems')));
    unsubs.push(listen('favorites', setFavorites, base('favorites')));
    unsubs.push(listen('debts', setDebts, base('debts')));
    unsubs.push(listen('recipes', setRecipes, base('recipes')));
    unsubs.push(listen('mealPlan', setMealPlan, base('mealPlan')));
    unsubs.push(listen('favoriteKinds', setFavoriteKinds, base('favoriteKinds')));
    unsubs.push(listen('plants', setPlants, base('plants')));
    unsubs.push(listen('events', setEvents, base('events')));
    unsubs.push(listen('myEvents', (l) => setMyEvents(l.map((e) => ({ ...e, private: true }))), collection(db, 'users', userDoc.id, 'events')));
    unsubs.push(listen('trips', setTrips, base('trips')));
    unsubs.push(listen('tripItems', setTripItems, base('tripItems')));
    unsubs.push(listen('bills', setBills, base('bills')));
    unsubs.push(listen('watch', setWatch, base('watch')));
    unsubs.push(listen('notes', setNotes, collection(db, 'users', userDoc.id, 'notes')));
    unsubs.push(listen('todos', setTodos, collection(db, 'users', userDoc.id, 'todos')));
    unsubs.push(
      onSnapshot(
        doc(db, 'households', hid, 'schedules', userDoc.id),
        snapOpts,
        (snap) => setMySchedule(snap.exists() ? { id: snap.id, ...snap.data() } : null),
        (err) => console.error('schedule', err)
      )
    );
    unsubs.push(listen('schedules', setSharedSchedules, query(base('schedules'), where('shared', '==', true))));
    return () => unsubs.forEach((u) => u());
  }, [hid, userDoc === undefined]);

  const value = useMemo(() => {
    const uid = authUser?.uid || null;
    const eventFiles = [...events, ...myEvents].filter((e) => e.attachmentOf);
    const allEvents = [...events, ...myEvents].filter((e) => !e.attachmentOf);
    const memberIds = household?.members || [];
    const info = household?.memberInfo || {};
    const members = memberIds.map((id, i) => ({
      uid: id,
      name: info[id]?.name || 'Member',
      color: info[id]?.color || MEMBER_COLORS[i % 2],
    }));
    const me = members.find((m) => m.uid === uid) || (uid ? { uid, name: userDoc?.displayName || authUser?.displayName || 'Me', color: MEMBER_COLORS[0] } : null);
    const partner = members.find((m) => m.uid !== uid) || null;
    const memberMap = Object.fromEntries(members.map((m) => [m.uid, m]));
    const nameOf = (id) => (id === uid ? globalThis.__t('You') : memberMap[id]?.name || globalThis.__t('Someone'));
    const storeMap = Object.fromEntries(stores.map((s) => [s.id, s]));
    const pendingDocs = Object.values(docPending).reduce((a, b) => a + b, 0);
    const pendingCount = Math.max(sync.pendingOps, pendingDocs);
    const ctx = hid && me ? { hid, uid, userName: me.name } : null;
    const schedules = Object.fromEntries(sharedSchedules.filter((x) => x.id !== uid).map((x) => [x.id, x]));
    if (uid) schedules[uid] = mySchedule;
    return {
      uid,
      authUser,
      userDoc,
      household,
      hid,
      items,
      stores,
      chores,
      activity,
      togetherCats,
      ideas,
      favorites,
      todos,
      debts,
      recipes,
      mealPlan,
      favoriteKinds,
      plants,
      events: events.filter((e) => !e.attachmentOf),
      eventFiles,
      myEvents,
      allEvents,
      trips,
      tripItems,
      bills,
      watch,
      notes,
      schedules,
      loaded,
      members,
      memberMap,
      me,
      partner,
      nameOf,
      storeMap,
      ctx,
      syncInfo: {
        online,
        pendingCount,
        fromCache,
        lastSynced: sync.lastSynced,
        lastError: sync.lastError,
        status: pendingCount > 0 ? (online ? 'syncing' : 'pending') : online ? 'synced' : 'offline',
      },
    };
  }, [authUser, userDoc, household, hid, items, stores, chores, activity, togetherCats, ideas, favorites, todos, debts, recipes, mealPlan, favoriteKinds, plants, events, myEvents, trips, tripItems, bills, watch, notes, mySchedule, sharedSchedules, loaded, docPending, fromCache, online, sync]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
