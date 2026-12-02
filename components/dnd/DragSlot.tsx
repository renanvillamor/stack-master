import { DragScope, PlayerSlot } from "@/types";
import React, { useEffect, useMemo, useRef } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { DropHandler, slotKey, useDragDrop } from "./DragDropProvider";

/** Hold this long before a drag starts, so a quick tap still opens the row's menu. */
const LONG_PRESS_MS = 350;

interface DragSlotProps {
  scope: DragScope;
  slot: PlayerSlot;
  /** Name shown on the floating chip. */
  label?: string;
  /** Team color for the chip and the drop highlight. */
  color: string;
  /** Omit to render the seat as plain content (read-only views, e.g. guests). */
  onDrop?: DropHandler;
  children: React.ReactNode;
}

/**
 * One seat on a stack/court card. An occupied seat can be long-pressed and
 * dragged; every seat (empty ones too) is a drop target. Dims while it's the
 * one being dragged and highlights while a drag hovers over it.
 */
export default function DragSlot({
  scope,
  slot,
  label,
  color,
  onDrop,
  children,
}: DragSlotProps) {
  const dnd = useDragDrop();
  const ref = useRef<View>(null);
  const key = slotKey(scope, slot);
  const enabled = !!dnd && !!onDrop;

  // Re-registers when the seat's occupant changes so drops see current data.
  useEffect(() => {
    if (!enabled || !dnd) return;
    return dnd.registerZone(key, { scope, slot, ref });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, slot.playerId]);

  const gesture = useMemo(() => {
    if (!enabled || !dnd || !slot.playerId) return null;
    return Gesture.Pan()
      .activateAfterLongPress(LONG_PRESS_MS)
      .runOnJS(true)
      .onStart((e) =>
        dnd.beginDrag(
          { scope, key, source: slot, label: label ?? "", color, onDrop: onDrop! },
          e.absoluteX,
          e.absoluteY,
          e.x,
          e.y,
        ),
      )
      .onUpdate((e) => dnd.moveDrag(e.absoluteX, e.absoluteY))
      .onEnd(() => dnd.endDrag(true))
      .onFinalize(() => dnd.endDrag(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, slot.playerId, label, color, onDrop]);

  if (!enabled || !dnd) return <>{children}</>;

  const isSource = dnd.sourceKey === key;
  const isHover = dnd.hoverKey === key;
  const body = (
    <View
      ref={ref}
      collapsable={false}
      style={{
        borderRadius: 8,
        opacity: isSource ? 0.35 : 1,
        backgroundColor: isHover ? color + "26" : "transparent",
        borderWidth: 1.5,
        borderColor: isHover ? color : "transparent",
        borderStyle: isHover ? "dashed" : "solid",
      }}
      testID={`drag-slot-${slot.containerId}-${slot.team}-${slot.index}`}
    >
      {children}
    </View>
  );
  return gesture ? <GestureDetector gesture={gesture}>{body}</GestureDetector> : body;
}
