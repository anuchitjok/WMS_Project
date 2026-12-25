# 3D warehouse view and layout editor

The **3D view** tab of Warehouse Operations (`/warehouse-layout`). It draws the warehouse from
Warehouse Master, the saved Floor Plan and live stock, and lets admins and warehouse managers
move, turn, resize, add and delete racks.

It is a frontend feature. It uses the existing API and tables; there is no 3D-only data store.

## Where the picture comes from

| On screen | Source |
|---|---|
| Racks, levels, columns, slots, codes | `GET /warehouse` (Warehouse Master) |
| Rack positions, aisles, doors, receiving and shipping areas | `GET /warehouse-layout/:warehouseId` (Floor Plan drawings) |
| Rack size | the Rack Type, or the rack's own size when it has no type |
| Floor size, shape and building height | the warehouse's length, width, height and outline |
| Slot colour, pallets and boxes | live stock, slot status and reservations |

Racks without a saved position are placed by the automatic layout.

Some things have no data in the system and are drawn for orientation only: walls, columns, lamps
and rack guards. They appear in **Full Warehouse** mode only. The line under the picture says when
the building height is an estimate.

If the warehouse has no length and width, the picture says **Warehouse size not set**. The floor
edge, walls and dimension lines are left out, because they would claim a scale nobody measured.

## The screen

The 3D stage fills the screen below the tabs. Everything else floats over it, so nothing ever changes
the size of the canvas. The figures, zones, setup checks and tasks are below the stage.

| | Where the details panel goes |
|---|---|
| Stage 1000 px or wider | right side, full form |
| 640 to 999 px | right side, opens in the short form |
| Below 640 px | sheet at the bottom, opens in the short form |

The panel is closed until something is picked. A click on a rack shows Rack Details, a click on a slot
shows Location Details, and another click swaps the content. The arrow switches between short and full.
**Close** or `Esc` returns to the whole warehouse; with a pick task on show, it returns to the task.

The camera frames what is picked in the part of the stage the panel leaves free. Opening or closing the
panel does not move the camera by itself; picking, closing, and the camera buttons do.

**Display** holds the building mode, roof, rack and zone names, and goods. Goods can be hidden only
while colouring by status, because the other modes use the colour of the goods.

## Editing the layout

Press **Edit layout**. The button shows for `SYSTEM_ADMIN` and `WAREHOUSE_MANAGER`; the API checks
the role again and answers 403 to anyone else. It is disabled while the plan waits for approval.

| Action | How | Saved |
|---|---|---|
| Move | drag the rack or an arrow, arrow keys, or type X and Z | on Save |
| Rotate | **Turn left / right 90°**, `R`, click or drag the ring, or choose 0/90/180/270° | on Save |
| Resize | drag a side handle or type the size (racks without a Rack Type), or choose another Rack Type with the same levels and columns | on Save |
| Zone | type or choose a zone | on Save |
| Add racks | Rack Type, zone and number, then a preview of the codes | at once, after confirming |
| Delete rack | refused while stock, history or open relocations refer to it | at once, after confirming |

Y is always 0: the database has no height above the floor for a rack.

**Undo** is `Ctrl+Z` and **redo** is `Ctrl+Y`. The keys also work with a Thai keyboard. Leaving with unsaved changes asks first.

### Checks before saving

- Blocks the save: outside the warehouse, overlapping another rack, moved onto an aisle, door or
  walkway. A walkway is an area whose metadata has `{"walkway": true}`.
- Warns only: already on an aisle before the edit, no slots, no size, no zone.

The API checks "outside" and "overlap" again. The aisle rule is checked in the browser only.

### What a save does

1. `PUT /warehouse-layout/:id/rack-positions` with the version that was loaded. If someone else
   saved in the meantime the answer is 409, nothing is written, and the draft stays on screen.
2. The previous positions are copied to this browser.
3. `PATCH /warehouse-master/racks/:id` for each rack with a new zone, size or type. If one is
   refused, the message names it; the positions from step 1 stay saved.

Saving an approved (`PUBLISHED`) plan returns it to `DRAFT`. The confirmation says so.

## Backup and recovery

- **Wrong positions saved.** Open the editor, choose *Restore the previous positions*, check, save.
  The copy lives in `localStorage` under `wms_w3d_positions_<warehouseId>`: one step back, on the
  computer that saved. It is also made before *Back to auto layout*.
- **Rack deleted by mistake.** Racks are soft-deleted. Restore them in Warehouse Master. The drawing
  stays on the Floor Plan until someone removes it there.
- **Undoing the feature.** Revert the frontend change. No migration or data change is needed.

There is no server-side history of layouts. That would need a new table.

## Code map

All in `frontend/src/components/warehouse-layout/`.

| File | Holds |
|---|---|
| `warehouse-3d.tsx` | the tab: data, filters, panels, editor wiring |
| `w3d-float.tsx` | the floating panel, its header and its size limits |
| `w3d-panels.tsx`, `w3d-rack-panel.tsx` | search and filters, Location Details, Rack Details |
| `w3d-overlays.tsx` | camera buttons, Display menu, minimap, legend |
| `scene-geometry.ts` | placement and overlap rules; pure |
| `scene-3d.tsx` | the canvas, camera, racks, stock, labels |
| `scene-env.tsx`, `scene-parts.ts`, `scene-instances.tsx` | building, shared geometry and textures, instancing |
| `pick.ts` | which slot or rack is under the pointer; pure |
| `layout-edit.ts` | draft, undo history, checks, backup; pure |
| `use-w3d-editor.ts` | editor state and the save sequence |
| `scene-edit.tsx`, `w3d-editor.tsx` | drag handles; toolbar, panel, dialogs |

Tests: `layout-edit.test.ts` covers the draft, checks, backup, shortcut keys, and slot picking on turned racks.

## Performance

Racks and stock are instanced, so draw calls do not grow with the number of racks. Far away, simpler
shapes are used. Frames are drawn only when something changes.

Measured on 25 December 2026 with 120 racks, 3,840 slots (about 9,400 stock rows across the test database), on a laptop with
Intel UHD Graphics, at 1440 × 900, on the development server:

| | Average frame | 95th percentile | Draw calls |
|---|---|---|---|
| Turning the view, far | 17.9 ms | 27.7 ms | 21 |
| Turning the view, near | 16.6 ms | 21.9 ms | 41 |
| Moving the pointer over racks | 17.5 ms | 25.7 ms | 20 |
| Turning the view while editing | 16.7 ms | 29.8 ms | 48 |

One frame of about 180 ms occurs when turning the view for the first time.

With the floating panel, same warehouse and laptop: opening it and gliding to the slot averages 21 ms a
frame (worst 101 ms), and turning the view with it open 20 ms. Opening it makes one API call, for the
contents of the slot. After opening and closing it six times the page still has the same canvas, the
same WebGL context and the same 23 textures.

`ContactShadows` from drei creates new textures each time its `scale` array changes identity, and
never frees them. Keep it inside `FloorShadow`, which holds the array still.

Textures are drawn on canvases with `willReadFrequently`, which keeps them out of graphics memory.
Without it, a graphics reset (driver restart, sleep, heavy load) blanks them and the floor turns black.
