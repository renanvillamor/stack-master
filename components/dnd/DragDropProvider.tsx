import { DragScope, PlayerSlot } from "@/types";
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { Animated, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

type Rect = { x: number; y: number; width: number; height: number };

interface Zone {
  scope: DragScope;
  slot: PlayerSlot;
  ref: React.RefObject<View | null>;
  rect?: Rect;
}

export type DropHandler = (from: PlayerSlot, to: PlayerSlot) => void;

interface ActiveDrag {
  scope: DragScope;
  key: string;
  source: PlayerSlot;
  label: string;
  color: string;
  onDrop: DropHandler;
}

interface DragDropContextValue {
  registerZone: (key: string, zone: Zone) => () => void;
  /** x/y: finger in gesture coordinates; localX/localY: finger inside the dragged seat. */
  beginDrag: (drag: ActiveDrag, x: number, y: number, localX: number, localY: number) => void;
  moveDrag: (x: number, y: number) => void;
  endDrag: (drop: boolean) => void;
  /** Key of the seat being dragged (rendered dimmed). */
  sourceKey: string | null;
  /** Key of the seat currently under the finger (rendered highlighted). */
  hoverKey: string | null;
  /**
   * True just after a drag ends. The finger lifting off also reaches the
   * row's own tap handler, which would open its menu; rows check this to
   * ignore that tap.
   */
  isTapSuppressed: () => boolean;
}

const DragDropContext = createContext<DragDropContextValue | null>(null);

export const slotKey = (scope: DragScope, slot: PlayerSlot) =>
  `${scope}:${slot.containerId}:${slot.team}:${slot.index}`;

/** How long after a drag ends a tap on a row is treated as part of the drag. */
const TAP_SUPPRESS_MS = 500;

const GHOST_W = 150;
const GHOST_H = 40;

/**
 * App-wide drag layer for moving players between seats (Stack and Court
 * screens). Seats register as drop zones; when a drag starts every zone of
 * that screen is measured in window coordinates, the finger position is
 * hit-tested against them, and a floating chip follows the finger. What a drop
 * actually does is decided by the screen's `onDrop`, which enforces locked
 * pairs and quorums. Mounted once at the root so the chip draws above
 * everything and shares the gesture handler's coordinate space.
 */
export function DragDropProvider({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const zones = useRef(new Map<string, Zone>());
  const active = useRef<ActiveDrag | null>(null);
  const hoverRef = useRef<string | null>(null);
  const suppressTapUntil = useRef(0);
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  // Position lives in an Animated value so moving the chip never re-renders.
  const position = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  const registerZone = useCallback((key: string, zone: Zone) => {
    zones.current.set(key, zone);
    return () => {
      if (zones.current.get(key) === zone) zones.current.delete(key);
    };
  }, []);

  const setHover = (key: string | null) => {
    if (hoverRef.current === key) return;
    hoverRef.current = key;
    setHoverKey(key);
  };

  const hitTest = (x: number, y: number) => {
    const d = active.current;
    if (!d) return null;
    for (const [key, z] of zones.current) {
      if (z.scope !== d.scope || !z.rect || key === d.key) continue;
      const r = z.rect;
      if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height) {
        return key;
      }
    }
    return null;
  };

  const moveDrag = useCallback((x: number, y: number) => {
    if (!active.current) return;
    position.setValue({ x: x - GHOST_W / 2, y: y - GHOST_H - 24 });
    setHover(hitTest(x, y));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const beginDrag = useCallback(
    (d: ActiveDrag, x: number, y: number, localX: number, localY: number) => {
      active.current = d;
      setDrag(d);
      // Lists may have scrolled since layout, so measure every seat now.
      // measureInWindow and the gesture's absolute coordinates can disagree on
      // Android (status bar / edge-to-edge), which shifted every seat's hit
      // area upward. The finger's offset inside the dragged seat is known, so
      // measuring that seat gives the exact correction for all the others.
      const source = zones.current.get(d.key);
      const measureAll = (dx: number, dy: number) => {
        for (const z of zones.current.values()) {
          if (z.scope !== d.scope) continue;
          z.ref.current?.measureInWindow((zx, zy, width, height) => {
            z.rect = { x: zx + dx, y: zy + dy, width, height };
          });
        }
      };
      if (source?.ref.current) {
        source.ref.current.measureInWindow((sx, sy) => {
          measureAll(x - localX - sx, y - localY - sy);
        });
      } else {
        measureAll(0, 0);
      }
      moveDrag(x, y);
    },
    [moveDrag],
  );

  const endDrag = useCallback((drop: boolean) => {
    const d = active.current;
    if (!d) return;
    const target = hoverRef.current ? zones.current.get(hoverRef.current) : undefined;
    active.current = null;
    suppressTapUntil.current = Date.now() + TAP_SUPPRESS_MS;
    setDrag(null);
    setHover(null);
    if (drop && target) d.onDrop(d.source, target.slot);
  }, []);

  const isTapSuppressed = useCallback(
    () => Date.now() < suppressTapUntil.current,
    [],
  );

  const value = useMemo(
    () => ({
      registerZone,
      beginDrag,
      moveDrag,
      endDrag,
      sourceKey: drag?.key ?? null,
      hoverKey,
      isTapSuppressed,
    }),
    [registerZone, beginDrag, moveDrag, endDrag, drag, hoverKey, isTapSuppressed],
  );

  return (
    <DragDropContext.Provider value={value}>
      <View style={{ flex: 1 }}>
        {children}
        {drag && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: GHOST_W,
              height: GHOST_H,
              transform: position.getTranslateTransform(),
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingHorizontal: 12,
              borderRadius: GHOST_H / 2,
              backgroundColor: theme.colors.surface,
              borderWidth: 2,
              borderColor: drag.color,
              elevation: 8,
              shadowColor: "#000",
              shadowOpacity: 0.25,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 4 },
            }}
            testID="drag-ghost"
          >
            <Icon source="account" size={20} color={drag.color} />
            <Text
              variant="labelLarge"
              numberOfLines={1}
              style={{ flex: 1, color: theme.colors.onSurface, fontWeight: "700" }}
            >
              {drag.label}
            </Text>
          </Animated.View>
        )}
      </View>
    </DragDropContext.Provider>
  );
}

export function useDragDrop() {
  return useContext(DragDropContext);
}

/** Wraps a row's tap handler so the tap that ends a drag doesn't also fire it. */
export function useDragAwarePress(onPress?: () => void) {
  const dnd = useContext(DragDropContext);
  if (!onPress) return undefined;
  return () => {
    if (dnd?.isTapSuppressed()) return;
    onPress();
  };
}
