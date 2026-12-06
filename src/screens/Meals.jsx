import { useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, ExternalLink, Moon, Plus, ShoppingCart, Soup, Trash2, X } from 'lucide-react';
import { useApp } from '../store';
import { Empty, Field, SearchBar, Segmented, Sheet, useConfirm, useToast } from '../components/ui';
import { addIngredientsToShopping, addRecipe, deleteRecipe, setMeal, updateRecipe } from '../actions';
import { addDays, parseDateStr, todayStr, toDateStr, toJsDate } from '../lib/dates';
import { formatQty, matches, normalize, parseQuickAdd } from '../lib/format';

const SLOTS = [
  { id: 'lunch', label: 'Lunch', Icon: Soup },
  { id: 'dinner', label: 'Dinner', Icon: Moon },
];
const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const shortFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

const mondayOf = (s) => {
  const d = parseDateStr(s);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toDateStr(d);
};

export const ingredientsToText = (list = []) => list.map((i) => [i.product, formatQty(i)].filter(Boolean).join(' ')).join('\n');
export const textToIngredients = (text) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => parseQuickAdd(l));

function useShoppingHelper() {
  const { items, stores, ctx } = useApp();
  return (ingredients, label) => {
    const pending = new Set(items.filter((i) => !i.purchased).map((i) => normalize(i.product)));
    const lastStore = {};
    const sorted = [...items].sort((a, b) => (toJsDate(a.addedAt)?.getTime() || 0) - (toJsDate(b.addedAt)?.getTime() || 0));
    for (const i of sorted) if (i.storeId) lastStore[normalize(i.product)] = i.storeId;
    const merged = {};
    for (const ing of ingredients) {
      const key = `${normalize(ing.product)}|${normalize(ing.unit)}`;
      if (merged[key]) {
        if (ing.quantity != null) merged[key].quantity = (merged[key].quantity || 0) + ing.quantity;
      } else merged[key] = { ...ing };
    }
    const all = Object.values(merged);
    const toAdd = all.filter((i) => !pending.has(normalize(i.product))).map((i) => ({ ...i, storeId: lastStore[normalize(i.product)] || stores[0]?.id }));
    if (toAdd.length) addIngredientsToShopping(ctx, toAdd, label);
    return { added: toAdd.length, skipped: all.length - toAdd.length };
  };
}

export default function Meals() {
  const [view, setView] = useState('plan');
  return (
    <div className="screen">
      <Segmented
        options={[
          { id: 'plan', label: 'Week plan' },
          { id: 'recipes', label: 'Recipes' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'plan' ? <WeekPlan /> : <Recipes />}
    </div>
  );
}

function WeekPlan() {
  const { mealPlan, recipes, ctx } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const addToShopping = useShoppingHelper();
  const today = todayStr();
  const [week, setWeek] = useState(today);
  const [pick, setPick] = useState(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const planMap = Object.fromEntries(mealPlan.map((p) => [p.id, p]));
  const recipeMap = Object.fromEntries(recipes.map((r) => [r.id, r]));

  const weekIngredients = [];
  const plannedRecipes = new Set();
  for (const d of days) {
    for (const s of SLOTS) {
      const m = planMap[d]?.[s.id];
      const r = m?.recipeId && recipeMap[m.recipeId];
      if (r && d >= today) {
        plannedRecipes.add(r.name);
        weekIngredients.push(...(r.ingredients || []));
      }
    }
  }

  const sendWeek = async () => {
    if (!weekIngredients.length) return toast('No planned recipes with ingredients in these days', { tone: 'warn' });
    if (!(await confirm({ title: 'Add ingredients to Shopping?', message: `From ${plannedRecipes.size} ${plannedRecipes.size === 1 ? 'recipe' : 'recipes'}: ${[...plannedRecipes].join(', ')}. Items already on the list are skipped.`, confirmLabel: 'Add' }))) return;
    const { added, skipped } = addToShopping(weekIngredients, `for meals from ${shortFmt.format(parseDateStr(week))}`);
    toast(added ? `🛒 ${added} added to Shopping${skipped ? ` · ${skipped} already there` : ''}` : 'Everything is already on the list');
  };

  return (
    <>
      <div className="week-nav">
        <button className="icon-btn" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week">
          <ChevronLeft size={20} />
        </button>
        <button className="week-label" onClick={() => setWeek(today)}>
          {week === today ? 'Next 7 days' : `${shortFmt.format(parseDateStr(week))} – ${shortFmt.format(parseDateStr(addDays(week, 6)))}`}
        </button>
        <button className="icon-btn" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week">
          <ChevronRight size={20} />
        </button>
      </div>

      <div className="days">
        {days.map((d) => (
          <div key={d} className={`day-card ${d === today ? 'today' : ''} ${d < today ? 'past' : ''}`}>
            <div className="day-name">{d === today ? 'Today' : dayFmt.format(parseDateStr(d))}</div>
            <div className="slots">
              {SLOTS.map(({ id, label, Icon }) => {
                const m = planMap[d]?.[id];
                return (
                  <button key={id} className={`slot ${m ? 'filled' : ''}`} onClick={() => setPick({ date: d, slot: id })}>
                    <Icon size={14} />
                    <span>{m ? m.title : label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <button className="btn primary full" onClick={sendWeek}>
        <ShoppingCart size={18} /> Ingredients to Shopping
      </button>
      {recipes.length === 0 && <p className="hint-text center">Tip: save recipes with their ingredients in the Recipes tab, then plan them here.</p>}
      {pick && <MealPicker {...pick} current={planMap[pick.date]?.[pick.slot]} onClose={() => setPick(null)} />}
    </>
  );
}

function MealPicker({ date, slot, current, onClose }) {
  const { recipes, ctx } = useApp();
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const list = recipes.filter((r) => matches(q, r.name)).sort((a, b) => a.name.localeCompare(b.name, 'el'));
  const choose = (meal) => {
    setMeal(ctx, date, slot, meal);
    onClose();
  };
  const title = `${SLOTS.find((s) => s.id === slot).label} · ${dayFmt.format(parseDateStr(date))}`;
  return (
    <Sheet open onClose={onClose} title={title}>
      <form
        className="quick-add flat"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          const match = recipes.find((r) => normalize(r.name) === normalize(text.trim()));
          choose(match ? { recipeId: match.id, title: match.name } : { title: text.trim() });
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a meal (e.g. Leftovers, Eating out)" aria-label="Meal" autoFocus />
        <button className="quick-btn primary" disabled={!text.trim()} aria-label="Set meal">
          <Plus size={20} />
        </button>
      </form>
      {recipes.length > 6 && <SearchBar value={q} onChange={setQ} placeholder="Search recipes" />}
      {list.length > 0 && (
        <ul className="list plain-list pick-list">
          {list.map((r) => (
            <li key={r.id} className={`row compact clickable ${current?.recipeId === r.id ? 'selected' : ''}`} onClick={() => choose({ recipeId: r.id, title: r.name })}>
              <BookOpen size={17} className="muted" />
              <div className="row-main">
                <div className="row-title">{r.name}</div>
                <div className="row-meta">{(r.ingredients || []).length} ingredients</div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {current && (
        <button className="btn ghost full danger-text clear-meal" onClick={() => choose(null)}>
          <X size={17} /> Clear {current.title}
        </button>
      )}
    </Sheet>
  );
}

function Recipes() {
  const { recipes } = useApp();
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  const [sheet, setSheet] = useState(null);
  const list = useMemo(() => recipes.filter((r) => matches(q, r.name, ingredientsToText(r.ingredients))).sort((a, b) => a.name.localeCompare(b.name, 'el')), [recipes, q]);

  return (
    <>
      <form
        className="quick-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setSheet({ draft: { name: name.trim() } });
          setName('');
        }}
      >
        <span className="quick-store static">📖</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New recipe name…" aria-label="New recipe" enterKeyHint="next" />
        <button className="quick-btn primary" disabled={!name.trim()} aria-label="Add recipe">
          <Plus size={20} />
        </button>
      </form>
      {recipes.length > 6 && <SearchBar value={q} onChange={setQ} placeholder="Search recipes or ingredients" />}
      {recipes.length === 0 ? (
        <Empty icon={<BookOpen size={34} />} title="Your recipe box" text="Save the dishes you cook often, with their ingredients. Then one tap puts everything on the shopping list." />
      ) : (
        <ul className="list">
          {list.map((r) => (
            <li key={r.id} className="row" onClick={() => setSheet({ recipe: r })}>
              <span className="row-emoji">🍽️</span>
              <div className="row-main">
                <div className="row-title">{r.name}</div>
                <div className="row-meta">
                  {(r.ingredients || [])
                    .slice(0, 4)
                    .map((i) => i.product)
                    .join(', ')}
                  {(r.ingredients || []).length > 4 ? '…' : ''}
                  {r.notes ? ' · 📝 steps' : ''}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {sheet && <RecipeSheet recipe={sheet.recipe} draft={sheet.draft} onClose={() => setSheet(null)} />}
    </>
  );
}

function RecipeSheet({ recipe, draft, onClose }) {
  const { ctx } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const addToShopping = useShoppingHelper();
  const [v, setV] = useState(() =>
    recipe ? { name: recipe.name, ingredients: ingredientsToText(recipe.ingredients), notes: recipe.notes || '', link: recipe.link || '' } : { name: '', ingredients: '', notes: '', link: '', ...draft }
  );
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));
  const valid = v.name.trim();
  const data = () => ({ ...v, ingredients: textToIngredients(v.ingredients) });

  const save = () => {
    if (!valid) return;
    if (recipe) updateRecipe(ctx, recipe, data());
    else addRecipe(ctx, data());
    toast(recipe ? 'Saved' : `${v.name.trim()} saved`);
    onClose();
  };
  const shop = () => {
    const ings = textToIngredients(v.ingredients);
    if (!ings.length) return toast('Add some ingredients first', { tone: 'warn' });
    const { added, skipped } = addToShopping(ings, `for ${v.name.trim()}`);
    toast(added ? `🛒 ${added} added to Shopping${skipped ? ` · ${skipped} already there` : ''}` : 'Everything is already on the list');
  };
  const remove = async () => {
    if (await confirm({ title: `Delete “${recipe.name}”?`, confirmLabel: 'Delete', danger: true })) {
      deleteRecipe(ctx, recipe);
      onClose();
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={recipe ? 'Recipe' : 'New recipe'}
      footer={
        <>
          {recipe && (
            <button className="btn ghost danger-text" onClick={remove} aria-label="Delete recipe">
              <Trash2 size={18} />
            </button>
          )}
          <button className="btn ghost" onClick={shop}>
            <ShoppingCart size={17} /> To Shopping
          </button>
          <button className="btn primary grow" onClick={save} disabled={!valid}>
            Save
          </button>
        </>
      }
    >
      <div className="form">
        <Field label="Name">
          <input value={v.name} onChange={set('name')} placeholder="e.g. Γεμιστά" />
        </Field>
        <Field label="Ingredients" hint="One per line. Quantity and unit at the end are optional, e.g. “Ντομάτες 1 κιλό”.">
          <textarea rows={7} value={v.ingredients} onChange={set('ingredients')} placeholder={'Ντομάτες 8\nΠιπεριές 4\nΡύζι 1 πακέτο\nΚιμάς 500 γρ.'} autoFocus={!recipe} />
        </Field>
        <Field label="How to make it" hint="Steps, cooking time, tips — write it any way you like.">
          <textarea className="steps-input" rows={10} value={v.notes} onChange={set('notes')} placeholder={'1. Πλένουμε και αδειάζουμε τις ντομάτες…\n2. Τσιγαρίζουμε το κρεμμύδι…\n3. Ψήνουμε 1 ώρα στους 180°'} />
        </Field>
        <Field label="Link (optional)" hint="A video or website with the recipe">
          <input value={v.link} onChange={set('link')} inputMode="url" placeholder="https://" />
        </Field>
        {recipe?.link && (
          <a className="btn ghost full" href={recipe.link} target="_blank" rel="noreferrer">
            <ExternalLink size={17} /> Open link
          </a>
        )}
      </div>
    </Sheet>
  );
}
