import { appView } from '../components/Layout';
import { useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, ExternalLink, Loader2, Moon, Pencil, Plus, ShoppingCart, Soup, Sparkles, Trash2, X } from 'lucide-react';
import { auth } from '../firebase';
import { recipeAiUrl } from '../config';
import { leadText, prepSteps, prepWhen } from '../lib/prep';
import { useApp } from '../store';
import { Empty, Field, SearchBar, Segmented, Sheet, useConfirm, useToast } from '../components/ui';
import { addIngredientsToShopping, addRecipe, deleteRecipe, setMeal, syncPrepEvents, updateRecipe } from '../actions';
import { addDays, LOCALE, parseDateStr, todayStr, toDateStr, toJsDate } from '../lib/dates';
import { formatAmount, formatQty, matches, normalize, parseQuickAdd, scaleIngredients, splitScaledText, UNIT_SUGGESTIONS } from '../lib/format';

const SLOTS = [
  { id: 'lunch', label: 'Lunch', short: 'Noon', Icon: Soup },
  { id: 'dinner', label: 'Dinner', short: 'Evening', Icon: Moon },
];
const dayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
const shortFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });

export const MAX_DISHES = 3;
export const mealDishes = (meal) => (!meal ? [] : Array.isArray(meal.items) ? meal.items : [{ recipeId: meal.recipeId || null, title: meal.title }]);
const toMeal = (dishes) => (dishes.length ? { items: dishes, title: dishes.map((d) => d.title).join(' + '), recipeId: dishes[0].recipeId || null } : null);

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

function useStoreGuess() {
  const { items, stores } = useApp();
  return useMemo(() => {
    const last = {};
    const sorted = [...items].sort((a, b) => (toJsDate(a.addedAt)?.getTime() || 0) - (toJsDate(b.addedAt)?.getTime() || 0));
    for (const i of sorted) if (i.storeId) last[normalize(i.product)] = i.storeId;
    const valid = new Set(stores.map((st) => st.id));
    return (product, preferred) => (preferred && valid.has(preferred) ? preferred : last[normalize(product)] && valid.has(last[normalize(product)]) ? last[normalize(product)] : stores[0]?.id);
  }, [items, stores]);
}

export function mergeIngredients(list) {
  const merged = {};
  for (const ing of list) {
    if (!ing?.product) continue;
    const key = `${normalize(ing.product)}|${normalize(ing.unit)}`;
    if (merged[key]) {
      if (ing.quantity != null) merged[key].quantity = (merged[key].quantity || 0) + ing.quantity;
    } else merged[key] = { ...ing };
  }
  return Object.values(merged);
}

function ShoppingReview({ ingredients, label, onClose }) {
  const { items, stores, ctx } = useApp();
  const toast = useToast();
  const guess = useStoreGuess();
  const pending = useMemo(() => new Set(items.filter((i) => !i.purchased).map((i) => normalize(i.product))), [items]);
  const [rows, setRows] = useState(() =>
    mergeIngredients(ingredients).map((i, idx) => {
      const already = pending.has(normalize(i.product));
      return { ...i, key: idx, storeId: guess(i.product, i.storeId), selected: !already, already };
    })
  );
  const update = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const chosen = rows.filter((r) => r.selected);
  const go = () => {
    if (!chosen.length) return onClose();
    addIngredientsToShopping(
      ctx,
      chosen.map(({ product, quantity, unit, storeId }) => ({ product, quantity: quantity ?? null, unit: unit || null, storeId })),
      label
    );
    toast(`🛒 ${chosen.length} added to Shopping`);
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Add to Shopping"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={go} disabled={!chosen.length}>
            <ShoppingCart size={17} /> Add {chosen.length}
          </button>
        </>
      }
    >
      <p className="sheet-text">Untick what you already have. Tap a store to change where you'll buy it this time.</p>
      <ul className="review-list">
        {rows.map((r) => (
          <li key={r.key} className={r.selected ? '' : 'off'}>
            <label className="review-check">
              <input type="checkbox" checked={r.selected} onChange={(e) => update(r.key, { selected: e.target.checked })} />
              <span className="review-name">
                <strong>{r.product}</strong>
                <span className="muted small">
                  {formatQty(r)}
                  {r.already ? `${formatQty(r) ? ' · ' : ''}already on the list` : ''}
                </span>
              </span>
            </label>
            <select className="review-store" value={r.storeId || ''} onChange={(e) => update(r.key, { storeId: e.target.value })} aria-label={`Store for ${r.product}`}>
              {stores.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.icon} {st.name}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

export default function Meals() {
  const fixed = appView();
  const [stored, setView] = useState('plan');
  const view = fixed || stored;
  return (
    <div className="screen">
      {!fixed && (
        <Segmented
          options={[
            { id: 'plan', label: 'Week plan' },
            { id: 'recipes', label: 'Recipes' },
          ]}
          value={view}
          onChange={setView}
        />
      )}
      {view === 'plan' ? <WeekPlan /> : <Recipes />}
    </div>
  );
}

function WeekPlan() {
  const { mealPlan, recipes, ctx } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const today = todayStr();
  const [week, setWeek] = useState(today);
  const [pick, setPick] = useState(null);
  const [review, setReview] = useState(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const planMap = Object.fromEntries(mealPlan.map((p) => [p.id, p]));
  const recipeMap = Object.fromEntries(recipes.map((r) => [r.id, r]));

  const [choose, setChoose] = useState(null);
  const plannedDishes = [];
  for (const d of days) {
    for (const sl of SLOTS) {
      if (d < today) continue;
      mealDishes(planMap[d]?.[sl.id]).forEach((dish, i) => {
        const r = dish.recipeId && recipeMap[dish.recipeId];
        if (r && (r.ingredients || []).length) plannedDishes.push({ key: `${d}-${sl.id}-${i}`, date: d, slot: sl, recipe: r, servings: dish.servings || r.servings || null });
      });
    }
  }

  const sendWeek = () => {
    if (!plannedDishes.length) return toast('No planned recipes with ingredients in these days', { tone: 'warn' });
    setChoose(plannedDishes);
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
              {SLOTS.map(({ id, short, Icon }) => {
                const m = planMap[d]?.[id];
                return (
                  <button key={id} className={`slot ${m ? 'filled' : ''}`} onClick={() => setPick({ date: d, slot: id })}>
                    <Icon size={14} />
                    {m && mealDishes(m).length > 1 ? (
                      <span className="slot-dishes">
                        {mealDishes(m).map((dish, i) => (
                          <span key={i}>{dish.title}</span>
                        ))}
                      </span>
                    ) : (
                      <span>{m ? m.title : __t(short)}</span>
                    )}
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
      {choose && (
        <PlanShopping
          dishes={choose}
          onClose={() => setChoose(null)}
          onNext={(r) => {
            setChoose(null);
            setReview(r);
          }}
        />
      )}
      {review && <ShoppingReview {...review} onClose={() => setReview(null)} />}
    </>
  );
}

function PlanShopping({ dishes, onClose, onNext }) {
  const [rows, setRows] = useState(() => dishes.map((d) => ({ ...d, selected: true, servings: d.servings || d.recipe.servings || 4 })));
  const update = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const chosen = rows.filter((r) => r.selected);
  const next = () => {
    const ingredients = chosen.flatMap((r) => scaleIngredients(r.recipe.ingredients || [], r.recipe.servings ? r.servings / r.recipe.servings : 1));
    onNext({ ingredients, label: `for ${[...new Set(chosen.map((r) => r.recipe.name))].join(', ')}` });
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Which recipes?"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={next} disabled={!chosen.length}>
            <ShoppingCart size={17} /> {__tt('Next ({0})', [chosen.length])}
          </button>
        </>
      }
    >
      <p className="sheet-text">Tick the dishes you want to shop for. Ingredients are scaled to the servings you set.</p>
      <div className="plan-shop-tools">
        <button className="link small" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, selected: true })))}>
          Select all
        </button>
        <button className="link small" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, selected: false })))}>
          Select none
        </button>
      </div>
      <ul className="review-list plan-shop">
        {rows.map((r) => (
          <li key={r.key} className={r.selected ? '' : 'off'}>
            <label className="review-check">
              <input type="checkbox" checked={r.selected} onChange={(e) => update(r.key, { selected: e.target.checked })} />
              <span className="review-name">
                <strong>{r.recipe.name}</strong>
                <span className="muted small">
                  {dayFmt.format(parseDateStr(r.date))} · {__t(r.slot.label)}
                </span>
              </span>
            </label>
            {r.selected && <ServingsStepper value={r.servings} base={r.recipe.servings || null} onChange={(n) => update(r.key, { servings: n })} />}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function MealPicker({ date, slot, current, onClose }) {
  const { recipes, ctx } = useApp();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const [dishes, setDishes] = useState(() => mealDishes(current));
  const list = recipes.filter((r) => matches(q, r.name)).sort((a, b) => a.name.localeCompare(b.name, 'el'));
  const full = dishes.length >= MAX_DISHES;

  const add = (dish) => {
    if (dishes.some((d) => (dish.recipeId && d.recipeId === dish.recipeId) || normalize(d.title) === normalize(dish.title))) return;
    if (full) return toast('Up to 3 dishes per meal', { tone: 'warn' });
    setDishes((ds) => [...ds, dish]);
  };
  const toggleRecipe = (r) => {
    const has = dishes.some((d) => d.recipeId === r.id);
    if (has) setDishes((ds) => ds.filter((d) => d.recipeId !== r.id));
    else add({ recipeId: r.id, title: r.name, servings: r.servings || null });
  };
  const close = () => {
    const before = JSON.stringify(mealDishes(current));
    if (JSON.stringify(dishes) !== before) {
      setMeal(ctx, date, slot, toMeal(dishes));
      syncPrepEvents(ctx, date, slot, dishes, Object.fromEntries(recipes.map((r) => [r.id, r])), prepSteps, prepWhen);
      const preps = dishes.flatMap((d) => prepSteps(recipes.find((r) => r.id === d.recipeId)?.notes));
      if (preps.length) toast(__tt('⏰ Added {0} prep reminder(s) to the calendar', [preps.length]));
    }
    onClose();
  };
  const title = `${SLOTS.find((s) => s.id === slot).label} · ${dayFmt.format(parseDateStr(date))}`;

  return (
    <Sheet
      open
      onClose={close}
      title={title}
      footer={
        <>
          {dishes.length > 0 && (
            <button className="btn ghost danger-text" onClick={() => setDishes([])}>
              <X size={17} /> Clear
            </button>
          )}
          <button className="btn primary grow" onClick={close}>
            Done
          </button>
        </>
      }
    >
      <div className="dish-slots">
        {Array.from({ length: MAX_DISHES }, (_, i) => {
          const d = dishes[i];
          return d ? (
            <span key={i} className="dish-chip">
              {d.recipeId ? '📖' : '🍽️'} <span className="dish-name">{d.title}</span>
              {d.servings ? (
                <span className="dish-servings">
                  <button onClick={() => setDishes((ds) => ds.map((x, j) => (j === i ? { ...x, servings: Math.max(1, x.servings - 1) } : x)))} aria-label="Fewer servings">
                    −
                  </button>
                  <span>{d.servings}🍽</span>
                  <button onClick={() => setDishes((ds) => ds.map((x, j) => (j === i ? { ...x, servings: Math.min(99, x.servings + 1) } : x)))} aria-label="More servings">
                    +
                  </button>
                </span>
              ) : null}
              <button className="dish-x" onClick={() => setDishes((ds) => ds.filter((_, j) => j !== i))} aria-label={`Remove ${d.title}`}>
                ×
              </button>
            </span>
          ) : (
            <span key={i} className="dish-chip empty">
              {i === 0 ? 'Main dish' : i === 1 ? 'Side dish' : 'Salad / extra'}
            </span>
          );
        })}
      </div>
      <form
        className="quick-add flat"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          const match = recipes.find((r) => normalize(r.name) === normalize(text.trim()));
          add(match ? { recipeId: match.id, title: match.name, servings: match.servings || null } : { recipeId: null, title: text.trim() });
          setText('');
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a dish (e.g. Rice, Salad, Eating out)" aria-label="Meal" autoFocus={!dishes.length} disabled={full} />
        <button className="quick-btn primary" disabled={!text.trim() || full} aria-label="Add dish">
          <Plus size={20} />
        </button>
      </form>
      {recipes.length > 6 && <SearchBar value={q} onChange={setQ} placeholder="Search recipes" />}
      {list.length > 0 && (
        <ul className="list plain-list pick-list">
          {list.map((r) => {
            const on = dishes.some((d) => d.recipeId === r.id);
            return (
              <li key={r.id} className={`row compact clickable ${on ? 'selected' : ''} ${full && !on ? 'dim' : ''}`} onClick={() => toggleRecipe(r)}>
                <span className={`pick-tick ${on ? 'on' : ''}`}>{on ? '✓' : '+'}</span>
                <div className="row-main">
                  <div className="row-title">{r.name}</div>
                  <div className="row-meta">{(r.ingredients || []).length} ingredients</div>
                </div>
              </li>
            );
          })}
        </ul>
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
            <li key={r.id} className="row" onClick={() => setSheet({ view: r })}>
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
                  {r.servings ? ` · 🍽 ${r.servings}` : ''}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {recipeAiUrl && (
        <button className="btn ai-btn" onClick={() => setSheet({ ai: true })}>
          <Sparkles size={18} /> New recipe from text or link
        </button>
      )}
      {sheet?.ai && <AiRecipe onDone={(draft) => setSheet({ draft })} onClose={() => setSheet(null)} />}
      <button className="link small import-link" onClick={() => setSheet({ import: true })}>
        ⤓ Import recipes
      </button>
      {sheet?.import && <ImportRecipes onClose={() => setSheet(null)} />}
      {sheet?.view && <RecipeView recipe={recipes.find((x) => x.id === sheet.view.id) || sheet.view} onEdit={() => setSheet({ recipe: sheet.view })} onClose={() => setSheet(null)} />}
      {sheet && !sheet.view && !sheet.import && !sheet.ai && <RecipeSheet recipe={sheet.recipe} draft={sheet.draft} onClose={() => setSheet(null)} />}
    </>
  );
}

function IngredientsEditor({ rows, setRows }) {
  const { stores } = useApp();
  const guess = useStoreGuess();
  const refs = useRef({});
  const update = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = (focus = true) => {
    const key = `n${Date.now()}${Math.random().toString(36).slice(2, 5)}`;
    setRows((rs) => [...rs, { key, product: '', quantity: '', unit: '', storeId: '', storeTouched: false }]);
    if (focus) setTimeout(() => refs.current[key]?.focus(), 30);
  };
  const remove = (key) => setRows((rs) => rs.filter((r) => r.key !== key));
  return (
    <div className="ing-editor">
      {rows.map((r) => (
        <div key={r.key} className="ing-row">
          <input
            ref={(el) => (refs.current[r.key] = el)}
            className="ing-product"
            value={r.product}
            onChange={(e) => update(r.key, { product: e.target.value })}
            onBlur={() => !r.storeTouched && r.product.trim() && update(r.key, { storeId: guess(r.product) })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addRow();
              }
            }}
            placeholder="Product"
            aria-label="Ingredient"
            enterKeyHint="next"
          />
          <input className="ing-qty" value={r.quantity} onChange={(e) => update(r.key, { quantity: e.target.value })} inputMode="decimal" placeholder="Qty" aria-label="Quantity" />
          <input className="ing-unit" value={r.unit} onChange={(e) => update(r.key, { unit: e.target.value })} list="unit-list-recipe" placeholder="Unit" aria-label="Unit" />
          <select className="ing-store" value={r.storeId || ''} onChange={(e) => update(r.key, { storeId: e.target.value, storeTouched: true })} aria-label="Store">
            <option value="">🏪 Store…</option>
            {stores.map((st) => (
              <option key={st.id} value={st.id}>
                {st.icon} {st.name}
              </option>
            ))}
          </select>
          <button type="button" className="icon-btn small" onClick={() => remove(r.key)} aria-label={`Remove ${r.product || 'ingredient'}`}>
            <X size={15} />
          </button>
        </div>
      ))}
      <datalist id="unit-list-recipe">
        {UNIT_SUGGESTIONS.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      <button type="button" className="btn ghost small add-ing" onClick={() => addRow()}>
        <Plus size={15} /> Add ingredient
      </button>
    </div>
  );
}

const toRows = (ingredients = []) =>
  ingredients.map((i, idx) => ({ key: `r${idx}`, product: i.product || '', quantity: i.quantity ?? '', unit: i.unit || '', storeId: i.storeId || '', storeTouched: !!i.storeId }));

const fromRows = (rows, guess) =>
  rows
    .filter((r) => r.product.trim())
    .map((r) => {
      const q = r.quantity === '' || r.quantity == null ? null : Number(String(r.quantity).replace(',', '.'));
      return { product: r.product.trim(), quantity: Number.isFinite(q) && q > 0 ? q : null, unit: String(r.unit || '').trim() || null, storeId: r.storeId || guess(r.product) || null };
    });

function RecipeSheet({ recipe, draft, onClose }) {
  const { ctx } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const guess = useStoreGuess();
  const [v, setV] = useState(() => (recipe ? { name: recipe.name, notes: recipe.notes || '', link: recipe.link || '', servings: recipe.servings || '' } : { name: '', notes: '', link: '', servings: 4, ...draft }));
  const [rows, setRows] = useState(() => {
    const r = toRows(recipe?.ingredients || draft?.ingredients);
    return r.length ? r : [{ key: 'r0', product: '', quantity: '', unit: '', storeId: '', storeTouched: false }];
  });
  const [review, setReview] = useState(null);
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));
  const valid = v.name.trim();
  const data = () => ({ ...v, servings: Number(v.servings) > 0 ? Number(v.servings) : null, ingredients: fromRows(rows, guess) });

  const save = () => {
    if (!valid) return;
    if (recipe) updateRecipe(ctx, recipe, data());
    else addRecipe(ctx, data());
    toast(recipe ? 'Saved' : `${v.name.trim()} saved`);
    onClose();
  };
  const shop = () => {
    const ings = fromRows(rows, guess);
    if (!ings.length) return toast('Add some ingredients first', { tone: 'warn' });
    setReview({ ingredients: ings, label: `for ${v.name.trim() || 'a recipe'}` });
  };
  const remove = async () => {
    if (await confirm({ title: `Delete “${recipe.name}”?`, confirmLabel: 'Delete', danger: true })) {
      deleteRecipe(ctx, recipe);
      onClose();
    }
  };

  return (
    <>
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
          <div className="field-row name-servings">
            <Field label="Name">
              <input value={v.name} onChange={set('name')} placeholder="e.g. Γεμιστά" />
            </Field>
            <Field label="Servings">
              <input value={v.servings} onChange={set('servings')} inputMode="numeric" placeholder="4" />
            </Field>
          </div>
          <div className="field">
            <span className="field-label">Ingredients</span>
            <IngredientsEditor rows={rows} setRows={setRows} />
          </div>
          <Field label="How to make it" hint="Steps, cooking time, tips. Put amounts in {curly brackets}, e.g. {200} ml water, and they change with the servings.">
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
      {review && <ShoppingReview {...review} onClose={() => setReview(null)} />}
    </>
  );
}

export function ServingsStepper({ value, onChange, base }) {
  return (
    <div className="servings">
      <button type="button" onClick={() => onChange(Math.max(1, value - 1))} aria-label="Fewer servings" disabled={value <= 1}>
        −
      </button>
      <span>
        <strong>{value}</strong> {value === 1 ? __t('serving') : __t('servings')}
        {base && value !== base ? <em className="servings-base">{__tt('(recipe: {0})', [base])}</em> : null}
      </span>
      <button type="button" onClick={() => onChange(Math.min(99, value + 1))} aria-label="More servings">
        +
      </button>
    </div>
  );
}

function RecipeView({ recipe, onEdit, onClose }) {
  const { storeMap } = useApp();
  const base = recipe.servings || null;
  const [servings, setServings] = useState(base || 4);
  const [review, setReview] = useState(null);
  const factor = base ? servings / base : 1;
  const ings = scaleIngredients(recipe.ingredients || [], factor);
  const steps = (recipe.notes || '').split('\n');

  return (
    <>
      <Sheet
        open
        onClose={onClose}
        title={recipe.name}
        footer={
          <>
            <button className="btn ghost" onClick={onEdit}>
              <Pencil size={17} /> Edit
            </button>
            <button className="btn primary grow" onClick={() => ings.length && setReview({ ingredients: ings, label: `for ${recipe.name} (${servings})` })} disabled={!ings.length}>
              <ShoppingCart size={17} /> To Shopping
            </button>
          </>
        }
      >
        {base ? (
          <ServingsStepper value={servings} onChange={setServings} base={base} />
        ) : (
          <p className="hint-text">Add the number of servings (Edit) to be able to scale this recipe.</p>
        )}
        {prepSteps(recipe.notes).length > 0 && (
          <div className="prep-banner">
            <strong>⏰ {__t('Needs preparation ahead')}</strong>
            {prepSteps(recipe.notes).map((p, i) => (
              <span key={i}>
                {leadText(p)}: {p.text}
              </span>
            ))}
            <span className="muted small">{__t('When you put it in the week plan, a reminder goes to the calendar at the right time.')}</span>
          </div>
        )}
        {ings.length > 0 && (
          <section className="recipe-section">
            <h4>Ingredients</h4>
            <ul className="ing-view">
              {ings.map((i, idx) => (
                <li key={idx}>
                  <span className="ing-amount">{[i.quantity != null ? formatAmount(i.quantity) : '', i.unit].filter(Boolean).join(' ')}</span>
                  <span className="grow">{i.product}</span>
                  {storeMap[i.storeId] && <span className="ing-store-icon" title={storeMap[i.storeId].name}>{storeMap[i.storeId].icon}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {recipe.notes && (
          <section className="recipe-section">
            <h4>How to make it</h4>
            <div className="steps-view">
              {steps.map((line, li) => (
                <p key={li} className={line.trim() ? '' : 'gap'}>
                  {splitScaledText(line, factor).map((part, pi) =>
                    part.amount != null ? (
                      <strong key={pi} className={part.scaled ? 'scaled' : ''}>
                        {part.amount}
                      </strong>
                    ) : (
                      <span key={pi}>{part.text}</span>
                    )
                  )}
                </p>
              ))}
            </div>
          </section>
        )}
        {recipe.link && (
          <a className="btn ghost full" href={recipe.link} target="_blank" rel="noreferrer">
            <ExternalLink size={17} /> Open link
          </a>
        )}
      </Sheet>
      {review && <ShoppingReview {...review} onClose={() => setReview(null)} />}
    </>
  );
}

function ImportRecipes({ onClose }) {
  const { ctx, stores, recipes } = useApp();
  const toast = useToast();
  const guess = useStoreGuess();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const storeByName = (name) => {
    if (!name) return null;
    const n = normalize(name);
    return stores.find((st) => normalize(st.name) === n || normalize(st.name).includes(n) || n.includes(normalize(st.name)))?.id || null;
  };
  const run = () => {
    setError('');
    let list;
    try {
      list = JSON.parse(text);
      if (!Array.isArray(list)) list = [list];
    } catch (e) {
      return setError(__t('This is not valid recipe data.'));
    }
    let added = 0;
    let updated = 0;
    for (const r of list) {
      if (!r?.name) continue;
      const ingredients = (r.ingredients || [])
        .filter((i) => i?.product)
        .map((i) => ({
          product: String(i.product).trim(),
          quantity: i.quantity == null || i.quantity === '' ? null : Number(i.quantity),
          unit: i.unit || null,
          storeId: storeByName(i.store) || guess(i.product),
        }));
      const data = { name: r.name, servings: r.servings || null, ingredients, notes: r.steps || r.notes || '', link: r.link || '' };
      const existing = recipes.find((x) => normalize(x.name) === normalize(r.name));
      if (existing) {
        updateRecipe(ctx, existing, data);
        updated += 1;
      } else {
        addRecipe(ctx, data);
        added += 1;
      }
    }
    toast(__tt('{0} recipes added, {1} updated', [added, updated]));
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Import recipes"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={run} disabled={!text.trim()}>
            Import
          </button>
        </>
      }
    >
      <p className="sheet-text">Paste recipe data here (JSON). Recipes with the same name are updated.</p>
      <textarea className="import-input" rows={12} value={text} onChange={(e) => setText(e.target.value)} aria-label="Recipe data" spellCheck={false} />
      {error && <p className="notice warn">{error}</p>}
    </Sheet>
  );
}

const AI_ERRORS = {
  unauthorized: 'Sign in again and retry.',
  forbidden: 'This account is not allowed to use recipe conversion.',
  fetch_failed: "Couldn't open that link. Paste the recipe text instead.",
  no_recipe: "I couldn't find a recipe in that text.",
  quota: 'Too many conversions right now. Try again in a little while.',
  busy: 'Gemini is overloaded right now. Try again in a minute.',
  not_configured: 'Recipe conversion is not set up yet.',
};

function AiRecipe({ onDone, onClose }) {
  const { stores } = useApp();
  const guess = useStoreGuess();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const storeId = (name, product) => {
    const n = normalize(name || '');
    const hit = n && stores.find((st) => normalize(st.name) === n || normalize(st.name).includes(n) || n.includes(normalize(st.name)));
    return hit?.id || guess(product);
  };

  const run = async () => {
    setError('');
    if (!navigator.onLine) return setError(__t('You need internet for this.'));
    setBusy(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(recipeAiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ input, stores: stores.map((st) => st.name) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.recipe) throw new Error(__t(AI_ERRORS[data.error] || 'Something went wrong. Try again.'));
      const r = data.recipe;
      onDone({
        name: r.name || '',
        servings: r.servings || 4,
        notes: r.steps || '',
        ingredients: (r.ingredients || [])
          .filter((i) => i?.product)
          .map((i) => ({ product: String(i.product), quantity: i.quantity ?? null, unit: i.unit || null, storeId: storeId(i.store, i.product) })),
      });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={busy ? () => {} : onClose}
      title="New recipe from text or link"
      footer={
        <>
          <button className="btn ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={run} disabled={busy || !input.trim()}>
            {busy ? (
              <>
                <Loader2 size={18} className="spin" /> Converting…
              </>
            ) : (
              <>
                <Sparkles size={18} /> Convert
              </>
            )}
          </button>
        </>
      }
    >
      <p className="sheet-text">Paste a recipe or a link to one. It comes back in your format: servings, ingredients with stores, steps with minutes and heat (x/9). You can check and change it before saving.</p>
      <textarea className="ai-input" rows={10} value={input} onChange={(e) => setInput(e.target.value)} placeholder="https://… or the recipe text" aria-label="Recipe text or link" disabled={busy} autoFocus />
      {busy && <p className="hint-text">This takes about 10–30 seconds.</p>}
      {error && <p className="notice warn">{error}</p>}
    </Sheet>
  );
}
