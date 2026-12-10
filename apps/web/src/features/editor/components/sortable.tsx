import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/cn.ts";

/** Vertical sortable list: pointer drag (with a small activation distance) and keyboard drag. */
export function SortableList({
  ids,
  names,
  onMove,
  className,
  children,
}: {
  ids: readonly string[];
  /** Human names for screen-reader announcements, aligned with `ids`. */
  names?: readonly string[];
  onMove: (from: number, to: number) => void;
  className?: string;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const indexOf = (id: UniqueIdentifier): number => ids.indexOf(String(id));
  const nameOf = (id: UniqueIdentifier): string =>
    names?.[indexOf(id)] ?? `item ${indexOf(id) + 1}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} is over position ${indexOf(over.id) + 1} of ${ids.length}.`
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} was moved to position ${indexOf(over.id) + 1} of ${ids.length}.`
        : `${nameOf(active.id)} was dropped.`,
    onDragCancel: ({ active }) => `Reordering ${nameOf(active.id)} was cancelled.`,
  };

  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    if (!over || active.id === over.id) return;
    const from = indexOf(active.id);
    const to = indexOf(over.id);
    if (from >= 0 && to >= 0) onMove(from, to);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{ announcements }}
    >
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <div className={className}>{children}</div>
      </SortableContext>
    </DndContext>
  );
}

/**
 * One sortable row. `children` receives the drag-handle button (render it wherever it fits)
 * and `isDragging`, so the row can show a lifted state.
 */
export function SortableItem({
  id,
  handleLabel,
  children,
}: {
  id: string;
  handleLabel: string;
  children: (api: { handle: ReactNode; isDragging: boolean }) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  // Lock to the vertical axis and never stretch the row while it is displaced.
  const style: CSSProperties = {
    transform: CSS.Transform.toString(
      transform ? { ...transform, x: 0, scaleX: 1, scaleY: 1 } : null,
    ),
    transition,
  };
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      aria-label={handleLabel}
      title="Drag to reorder"
      className={cn(
        "inline-flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-900 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-slate-50",
        isDragging && "cursor-grabbing text-slate-900 dark:text-accent-400",
      )}
      {...attributes}
      {...listeners}
    >
      <GripVertical className="size-4" aria-hidden="true" />
    </button>
  );
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn("relative motion-reduce:transition-none!", isDragging && "z-20")}
    >
      {children({ handle, isDragging })}
    </div>
  );
}

/** Up/down buttons: the keyboard and touch alternative to dragging. */
export function MoveButtons({
  label,
  index,
  count,
  onMove,
}: {
  label: string;
  index: number;
  count: number;
  onMove: (to: number) => void;
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={`Move ${label} up`}
        disabled={index <= 0}
        onClick={() => {
          onMove(index - 1);
        }}
      >
        <ArrowUp className="size-4" aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={`Move ${label} down`}
        disabled={index >= count - 1}
        onClick={() => {
          onMove(index + 1);
        }}
      >
        <ArrowDown className="size-4" aria-hidden="true" />
      </Button>
    </>
  );
}

/** Shared "picked up" look for a card or row. */
export const LIFTED =
  "scale-[1.01] bg-white shadow-2xl ring-2 ring-accent-500 dark:bg-slate-900 motion-reduce:scale-100";
