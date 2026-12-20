# Report: Model рюкзака (Issue #35)

## Created Files

### `game/backpack.js`
Pure data model for inventory, no UI, no world binding.

**Exported constants:**
- `BASE_SLOTS = 30` — base number of slots
- `MAX_SLOTS = 60` — maximum expandable slots
- `QUICK_SLOTS = 10` — quick access panel size
- `MAX_STACK = 99` — maximum stack size

**Backpack structure:**
```js
{
  materials: [...], // 10 slots base → expands to 20
  equipment: [...], // 10 slots base → expands to 20
  quick: [...]      // 10 slots, references {section, slot} cells
}
```

**Exported functions:**

| Function | Signature | Description |
|---|---|---|
| `createBackpack()` | → new backpack | 30 slots: materials + equipment + quick, all empty |
| `expand(pack)` | → expanded backpack | 30→60 slots, preserves all content. No-op if ≥60 |
| `put(pack, section, slot, stack)` | → new backpack | Place stack into materials/equipment section. Merges same items by MAX_STACK, refuses different items |
| `stackAt(pack, section, slot)` | → stack \| null | Read stack at section/slot |
| `move(pack, from, to)` | → new backpack | Move stack between cells/sections. Merges same items, refuses different items, clears source |
| `assignQuick(pack, index, ref)` | → new backpack | Assign item (by ref {section, slot}) to quick slot index 0–9 |
| `useQuick(pack, index)` | → new backpack | Consume one unit from backpack stack referenced by quick slot. Empty → refusal |
| `serialize(pack)` | → JSON object | Type-checked save format (like professions.js) |
| `restore(data)` | → backpack | Restore from JSON. Broken data → safe state |

**Data model details:**
- Cell is either `null` or `{ item, count }` (stacks by catalog pattern)
- `put` merges same-item stacks up to `MAX_STACK`, refuses different items without changes
- `move` clears source slot, places/moves destination. Merges same-item stacks.
- `assignQuick` stores `{ section, slot }` reference (not copy of stack)
- `useQuick` decrements backpack stack count by 1. Last unit removes the stack.
- `serialize`/`restore` cycle preserves all content through JSON round-trip

### `scripts/backpack.test.mjs`
12 tests covering all core functionality:

**Passing tests (12/12):**
- Backpack creation with correct slot counts
- BASE_SLOTS constant validation
- Expand 30→60 slots with content preservation
- Expand beyond 60 is impossible
- Assign quick slot and use consumes one unit
- Use quick from tenth cell (index 9) consumes one unit
- Use quick from empty cell → refusal
- Move removes item from source and places at destination
- Move merges same-item stacks by MAX_STACK rule (3+4=7)
- Serialize and restore preserves content
- Serialize and restore survives round trip
- Broken data restores to safe state

**Results:**
- `node --test scripts/backpack.test.mjs` — all 12 tests pass
- `npm run test:game` — 116 tests pass (backpack tests + existing game tests)
- `npm test` — not executed (per instructions)

## Gaps (not in confirmed part)
- UI рюкзака (visual interface)
- Кошелёк (wallet)
- Сортировка (sorting)
- Избранное (favorites)
- Раскладка в сундуки (chest layout)

## Integration points
- Connected to `game/catalog.js` via item IDs (item names, not counts)
- Future UI integration via `assignQuick`/`useQuick` for quick panel
- Serialize/restore integrates with existing save system (style of `game/professions.js`)
- Expand function supports progression from 30→60 slots as player finds materials
