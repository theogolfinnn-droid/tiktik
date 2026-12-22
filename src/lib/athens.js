import { todayStr } from './dates';

export function goPreset(g) {
  const today = todayStr();
  const date = g.date && g.date >= today ? g.date : today;
  const time = /^\d{1,2}:\d{2}/.test(g.time || '') ? g.time.slice(0, 5).padStart(5, '0') : null;
  const endIso = g.end && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(g.end) ? g.end : null;
  const endTime = endIso ? endIso.slice(11, 16) : /^\d{1,2}:\d{2}$/.test(g.endTime || '') ? g.endTime.padStart(5, '0') : '';
  const endDate = endIso && endIso.slice(0, 10) > date ? endIso.slice(0, 10) : '';
  return { title: g.title, date, endDate, allDay: !time, time: time || '20:00', endTime, location: g.place || '', link: g.link || '', kind: 'social', reminders: time ? [1440, 120] : [0], notify: 'both', private: false };
}

const CAT = { music: ['concerts', 'Συναυλίες'], concerts: ['concerts', 'Συναυλίες'], theatre: ['theatre', 'Θέατρο'], standup: ['standup', 'Stand-up'], cinema: ['movies', 'Ταινίες'], city: ['outings', 'Εκδρομές'] };

export function athensActions(group, e) {
  const [cat, catName] = CAT[group] || [];
  const today = todayStr();
  if (group === 'music')
    return { save: { v: { title: e.title, notes: [e.venue, e.time].filter(Boolean).join(' · ') || null, link: e.link, date: e.date }, cat, catName }, go: { title: e.title, date: e.date, time: e.time, end: e.end, place: e.venue, link: e.link } };
  if (group === 'cinema') return { save: { v: { title: e.title, notes: e.genre || null, link: e.link }, cat, catName }, go: { title: `🎬 ${e.title}`, link: e.link } };
  if (group === 'city') {
    const long = e.from && e.to && Math.round((Date.parse(e.to) - Date.parse(e.from)) / 86400000) >= 2 && e.from <= today;
    return {
      save: { v: { title: e.title, notes: [e.place, e.area, e.time].filter(Boolean).join(' · ') || null, link: e.link, date: long ? null : e.from }, cat, catName },
      go: { title: e.title, date: long ? null : e.from, time: e.time, endTime: e.endTime, place: [e.place, e.area].filter(Boolean).join(', '), link: e.link },
    };
  }
  return { save: { v: { title: e.title, notes: [e.venue, e.dates].filter(Boolean).join(' · ') || null, link: e.link }, cat, catName }, go: { title: e.title, place: e.venue, link: e.link } };
}

export function ideaCategory(togetherCats, cat, catName) {
  const find = (id, name) => togetherCats.find((c) => c.id === id)?.id || togetherCats.find((c) => c.name === name)?.id || null;
  return (cat && find(cat, catName)) || (cat === 'standup' ? find('theatre', 'Θέατρο') : null);
}
