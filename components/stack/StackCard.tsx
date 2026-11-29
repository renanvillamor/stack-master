import { useIsSmallDevice } from "@/hooks/useResponsiveColumns";
import {
  DropHandler,
  useDragAwarePress,
} from "@/components/dnd/DragDropProvider";
import DragSlot from "@/components/dnd/DragSlot";
import { PlayerRating, PlayerSlot, Stack } from "@/types";
import { formatLastPlayed } from "@/utils/time";
import { differenceInHours, differenceInMinutes } from "date-fns";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import {
  Button,
  Card,
  Chip,
  Icon,
  IconButton,
  Text,
  TouchableRipple,
  useTheme,
} from "react-native-paper";

interface StackCardProps {
  stack: Stack;
  index: number;
  getPlayerName: (playerId: string) => string;
  getPlayerRating: (playerId: string) => PlayerRating;
  /** ISO timestamp of the player's last game, or null if they haven't played — same value shown on the Player Card. */
  getPlayerLastPlayed: (playerId: string) => string | null;
  /** True when the given player is lock-paired with someone. */
  isPlayerLocked?: (playerId: string) => boolean;
  /** True when playerIdA and playerIdB were teammates in each other's most recent recorded match — flags a repeat team combo so the admin can shuffle instead. */
  isRepeatTeam?: (playerIdA: string, playerIdB: string) => boolean;
  /**
   * The session's average player wait in ms (see computeMatchLogStats). A
   * player whose time since their last game exceeds it gets an amber "long
   * wait" last-played label. null/undefined = not enough data, no alert.
   */
  longWaitMs?: number | null;
  courtName?: string;
  /** True when this is the stack that will be suggested for the next freed court. */
  isUpNext?: boolean;
  /** True when this stack has been manually pinned to jump the queue. */
  isPinned?: boolean;
  /** True when this stack is tagged as a quorum — locked against per-player removal/move. */
  isQuorum?: boolean;
  /** Whether to show the "Stack" title and queue position badge — the global queue order is confusing when split into group columns. */
  showLabel?: boolean;
  onMorePress?: () => void;
  onMoveToCourt?: () => void;
  /** Speaks this stack's match call-out. The button only renders when provided (Match Announcer setting on). */
  onAnnounce?: () => void;
  onPlayerPress?: (playerId: string, team: 1 | 2) => void;
  /** Long-press drag of a player onto another seat (any stack card on the Stack screen). Omit to disable dragging. */
  onPlayerDrop?: DropHandler;
  /** Guest-viewer mode: hides the more-menu and Move to Court button entirely instead of just disabling them. */
  readOnly?: boolean;
}

const TEAM1_COLOR = "#DC2626"; // red
const TEAM2_COLOR = "#1D4ED8"; // blue
const REPEAT_WARNING_COLOR = "#B45309"; // amber-700
const LONG_WAIT_COLOR = "#C2410C"; // orange-700

/** Queue badge colors by stack type (gray / green / red): the badge color alone marks winner/loser stacks. */
const TYPE_BADGE: Record<
  Stack["type"],
  { bg: string; fg: string; icon?: string; label: string }
> = {
  default: { bg: "#E5E7EB", fg: "#374151", label: "Stack" },
  winners: {
    bg: "#BBF7D0",
    fg: "#166534",
    icon: "trophy",
    label: "Winners stack",
  },
  losers: {
    bg: "#FECACA",
    fg: "#991B1B",
    icon: "refresh",
    label: "Losers stack",
  },
};

function formatRating(rating: PlayerRating): string {
  return rating === "NR" ? "NR" : rating.toFixed(1);
}

function formatElapsed(iso: string): string {
  const now = new Date();
  const date = new Date(iso);
  const minutes = differenceInMinutes(now, date);
  if (minutes < 1) return "Just now";
  if (minutes === 1) return "1 min ago";
  if (minutes < 60) return `${minutes} mins ago`;
  const hours = differenceInHours(now, date);
  if (hours === 1) return "1 hr ago";
  if (hours < 24) return `${hours} hrs ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

/** One seat: the row below, made draggable/droppable when the card allows it. */
function PlayerAvatar(
  props: React.ComponentProps<typeof PlayerAvatarContent> & {
    slot: PlayerSlot;
    onPlayerDrop?: DropHandler;
  },
) {
  const { slot, onPlayerDrop, ...rest } = props;
  const onPress = useDragAwarePress(rest.onPress);
  return (
    <DragSlot
      scope="stack"
      slot={slot}
      label={rest.playerId ? rest.getPlayerName(rest.playerId) : undefined}
      color={rest.accentColor}
      onDrop={onPlayerDrop}
    >
      <PlayerAvatarContent {...rest} onPress={onPress} />
    </DragSlot>
  );
}

/** Coloured circle with account icon or a dashed empty circle */
function PlayerAvatarContent({
  playerId,
  getPlayerName,
  getPlayerRating,
  getPlayerLastPlayed,
  longWaitMs,
  isLocked,
  accentColor,
  onPress,
}: {
  playerId?: string;
  getPlayerName: (id: string) => string;
  getPlayerRating: (id: string) => PlayerRating;
  getPlayerLastPlayed: (id: string) => string | null;
  longWaitMs?: number | null;
  isLocked?: boolean;
  accentColor: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const isSmallDevice = useIsSmallDevice();

  if (!playerId) {
    // Same two-line shape as an occupied seat (name line + the small
    // rating/last-played line, kept invisible) so a stack with empty seats
    // is exactly as tall as a full one.
    const emptyCircle = (
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          borderWidth: 1.5,
          borderColor: theme.colors.outline,
          borderStyle: "dashed",
        }}
      />
    );
    const emptyLabel = (
      <Text
        variant="bodyMedium"
        style={{ color: theme.colors.outline, fontStyle: "italic" }}
      >
        Empty
      </Text>
    );
    const detailSpacer = (
      <Text
        // Bold like the rating text it stands in for (bold measures a hair taller).
        style={{ fontSize: 11, fontWeight: "700", opacity: 0 }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {" "}
      </Text>
    );
    return isSmallDevice ? (
      <View
        style={{ gap: 2, paddingVertical: 2, paddingHorizontal: 2, opacity: 0.4 }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {emptyCircle}
          {emptyLabel}
        </View>
        {detailSpacer}
      </View>
    ) : (
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingVertical: 2,
          paddingHorizontal: 2,
          opacity: 0.4,
        }}
      >
        {emptyCircle}
        <View style={{ flex: 1, gap: 2 }}>
          {emptyLabel}
          {detailSpacer}
        </View>
      </View>
    );
  }

  const name = getPlayerName(playerId);
  const rating = getPlayerRating(playerId);
  const lastPlayed = getPlayerLastPlayed(playerId);
  // Waiting longer than the session's average wait → flag for the host.
  // Players who haven't played yet have no measurable wait, so never flag.
  const isLongWait =
    longWaitMs != null &&
    lastPlayed != null &&
    Date.now() - new Date(lastPlayed).getTime() > longWaitMs;
  const lastPlayedColor = isLongWait
    ? LONG_WAIT_COLOR
    : theme.colors.onSurfaceVariant;

  const avatar = (
    <View
      style={{
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: accentColor + "28",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon source="account" size={20} color={accentColor} />
    </View>
  );
  const lockIcon = isLocked ? (
    <Icon source="lock" size={13} color={accentColor} />
  ) : null;
  const ratingBadge = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
      <Icon
        source="medal-outline"
        size={11}
        color={theme.colors.onSurfaceVariant}
      />
      <Text
        style={{
          color: theme.colors.onSurfaceVariant,
          fontSize: 11,
          fontWeight: "700",
        }}
      >
        {formatRating(rating)}
      </Text>
    </View>
  );
  const lastPlayedBadge = (
    <View
      accessibilityLabel={
        isLongWait
          ? `Last played ${formatLastPlayed(lastPlayed)}, longer than the average wait`
          : undefined
      }
      testID={isLongWait ? `stack-card-long-wait-${playerId}` : undefined}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        flexShrink: 1,
      }}
    >
      <Icon
        source={isLongWait ? "clock-alert-outline" : "clock-outline"}
        size={11}
        color={lastPlayedColor}
      />
      <Text
        style={{
          color: lastPlayedColor,
          fontSize: 11,
          fontWeight: isLongWait ? "700" : "400",
          flexShrink: 1,
        }}
        numberOfLines={1}
      >
        {formatLastPlayed(lastPlayed)}
      </Text>
    </View>
  );

  return (
    <TouchableRipple
      onPress={onPress}
      borderless
      style={{ borderRadius: 8 }}
      rippleColor={accentColor + "30"}
      testID={`stack-card-player-${playerId}`}
    >
      {isSmallDevice ? (
        // Phones: name gets its own full-width row so it doesn't truncate;
        // indicators drop to a second row.
        <View style={{ gap: 2, paddingVertical: 2, paddingHorizontal: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {avatar}
            <Text
              variant="bodyMedium"
              style={{ color: theme.colors.onSurface, flex: 1 }}
              numberOfLines={1}
            >
              {name}
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {ratingBadge}
            {lastPlayedBadge}
            <View style={{ flex: 1 }} />
            {lockIcon}
          </View>
        </View>
      ) : (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingVertical: 2,
            paddingHorizontal: 2,
          }}
        >
          {avatar}
          <View style={{ flex: 1, gap: 2 }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Text
                variant="bodyMedium"
                style={{ color: theme.colors.onSurface, flexShrink: 1 }}
                numberOfLines={1}
              >
                {name}
              </Text>
              {ratingBadge}
              <View style={{ flex: 1 }} />
              {lockIcon}
            </View>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              {lastPlayedBadge}
            </View>
          </View>
        </View>
      )}
    </TouchableRipple>
  );
}

export default function StackCard({
  stack,
  index,
  getPlayerName,
  getPlayerRating,
  getPlayerLastPlayed,
  isPlayerLocked,
  isRepeatTeam,
  longWaitMs,
  courtName,
  isUpNext,
  isPinned,
  isQuorum,
  showLabel = true,
  onMorePress,
  onMoveToCourt,
  onAnnounce,
  onPlayerPress,
  onPlayerDrop,
  readOnly = false,
}: StackCardProps) {
  const theme = useTheme();
  const totalPlayers =
    stack.team1.playerIds.length + stack.team2.playerIds.length;
  const isFull = totalPlayers === 4;
  const typeBadge = TYPE_BADGE[stack.type];

  /**
   * A full team's two players flagged as a repeat combo when they're not
   * lock-paired to each other (locking is a deliberate, persistent pairing
   * choice, so it's never a "repeat" warning) and were teammates in their
   * most recent match.
   */
  const isTeamRepeat = (playerIds: string[]) => {
    if (playerIds.length !== 2) return false;
    const [a, b] = playerIds;
    if (isPlayerLocked?.(a) && isPlayerLocked?.(b)) return false;
    return !!isRepeatTeam?.(a, b);
  };
  const team1IsRepeat = isTeamRepeat(stack.team1.playerIds);
  const team2IsRepeat = isTeamRepeat(stack.team2.playerIds);

  // Re-render periodically so the "time elapsed" label stays fresh.
  const [, forceTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => forceTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  return (
    <Card
      mode="elevated"
      testID={`stack-card-${stack.id}`}
      style={{
        borderLeftWidth: 4,
        borderLeftColor: isFull
          ? theme.colors.primary
          : theme.colors.surfaceVariant,
      }}
    >
      <View className="px-4 pt-3 pb-3">
        {/* Header */}
        <View className="flex-row items-center mb-3">
          {/* Queue badge — colored by stack type (winners yellow, losers
              red). Shows the queue position when showLabel is on; in group
              columns (no position) only winner/loser stacks get a badge, with
              an icon in place of the number. */}
          {(showLabel || stack.type !== "default") && (
            <View
              accessibilityLabel={
                showLabel ? `${typeBadge.label} ${index}` : typeBadge.label
              }
              testID={`stack-card-badge-${stack.id}`}
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                backgroundColor: typeBadge.bg,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {showLabel ? (
                <Text
                  variant="labelSmall"
                  style={{
                    color: typeBadge.fg,
                    fontWeight: "700",
                    fontSize: 11,
                  }}
                >
                  {index}
                </Text>
              ) : (
                <Icon source={typeBadge.icon!} size={14} color={typeBadge.fg} />
              )}
            </View>
          )}

          <View className="flex-1" />

          {/* Time since the stack was created */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              marginRight: 6,
            }}
          >
            <Icon
              source="clock-outline"
              size={12}
              color={theme.colors.onSurfaceVariant}
            />
            <Text
              variant="labelSmall"
              style={{ color: theme.colors.onSurfaceVariant }}
              testID={`stack-card-elapsed-${stack.id}`}
            >
              {formatElapsed(stack.createdAt)}
            </Text>
          </View>

          {isUpNext && (
            <Chip
              compact
              icon={isPinned ? "lock" : "arrow-up-bold-circle-outline"}
              style={{
                backgroundColor: "#FDBA74",
                marginRight: 4,
              }}
              textStyle={{ color: "#7C2D12", fontSize: 11 }}
            >
              Up Next
            </Chip>
          )}

          {isPinned && !isUpNext && (
            <Chip
              compact
              icon="pin"
              style={{
                backgroundColor: "#FDE68A",
                marginRight: 4,
              }}
              textStyle={{ color: "#78350F", fontSize: 11 }}
            >
              Pinned
            </Chip>
          )}

          {isQuorum && (
            <Chip
              compact
              icon="account-group"
              style={{
                backgroundColor: "#E0E7FF",
                marginRight: 4,
              }}
              textStyle={{ color: "#3730A3", fontSize: 11 }}
            >
              Quorum
            </Chip>
          )}

          {isFull && (
            <Chip
              compact
              icon="check-circle-outline"
              style={{
                backgroundColor: theme.colors.primaryContainer,
                marginRight: 4,
              }}
              textStyle={{
                color: theme.colors.onPrimaryContainer,
                fontSize: 12,
              }}
            >
              Ready
            </Chip>
          )}

          {!readOnly && (
            <IconButton
              icon="dots-vertical"
              size={20}
              iconColor={theme.colors.onSurfaceVariant}
              onPress={onMorePress}
              testID={`stack-card-menu-${stack.id}`}
            />
          )}
        </View>

        {/* Teams side by side */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {/* Team 1 */}
          <View
            style={{
              flex: 1,
              backgroundColor: TEAM1_COLOR + "0D",
              borderRadius: 10,
              padding: 10,
              gap: 8,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text
                variant="labelSmall"
                style={{
                  color: TEAM1_COLOR,
                  fontWeight: "700",
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                }}
              >
                Team 1
              </Text>
              {team1IsRepeat && (
                <View
                  testID={`stack-card-repeat-warning-${stack.id}-team1`}
                  accessibilityLabel="Repeat team from last match"
                >
                  <Icon
                    source="alert-circle"
                    size={14}
                    color={REPEAT_WARNING_COLOR}
                  />
                </View>
              )}
            </View>
            <PlayerAvatar
              slot={{
                containerId: stack.id,
                team: 1,
                index: 0,
                playerId: stack.team1.playerIds[0],
              }}
              onPlayerDrop={readOnly ? undefined : onPlayerDrop}
              playerId={stack.team1.playerIds[0]}
              getPlayerName={getPlayerName}
              getPlayerRating={getPlayerRating}
              getPlayerLastPlayed={getPlayerLastPlayed}
              longWaitMs={longWaitMs}
              isLocked={
                stack.team1.playerIds[0]
                  ? isPlayerLocked?.(stack.team1.playerIds[0])
                  : false
              }
              accentColor={TEAM1_COLOR}
              onPress={
                stack.team1.playerIds[0] && onPlayerPress
                  ? () => onPlayerPress(stack.team1.playerIds[0], 1)
                  : undefined
              }
            />
            <PlayerAvatar
              slot={{
                containerId: stack.id,
                team: 1,
                index: 1,
                playerId: stack.team1.playerIds[1],
              }}
              onPlayerDrop={readOnly ? undefined : onPlayerDrop}
              playerId={stack.team1.playerIds[1]}
              getPlayerName={getPlayerName}
              getPlayerRating={getPlayerRating}
              getPlayerLastPlayed={getPlayerLastPlayed}
              longWaitMs={longWaitMs}
              isLocked={
                stack.team1.playerIds[1]
                  ? isPlayerLocked?.(stack.team1.playerIds[1])
                  : false
              }
              accentColor={TEAM1_COLOR}
              onPress={
                stack.team1.playerIds[1] && onPlayerPress
                  ? () => onPlayerPress(stack.team1.playerIds[1], 1)
                  : undefined
              }
            />
          </View>

          {/* VS divider */}
          <View
            style={{
              alignItems: "center",
              justifyContent: "center",
              width: 28,
            }}
          >
            <View
              style={{
                width: 1,
                flex: 1,
                backgroundColor: theme.colors.outlineVariant,
              }}
            />
            <View
              style={{
                paddingVertical: 4,
                paddingHorizontal: 2,
                backgroundColor: "transparent",
              }}
            >
              <Text
                variant="labelSmall"
                style={{
                  color: theme.colors.onSurfaceVariant,
                  fontWeight: "700",
                  fontSize: 10,
                }}
              >
                VS
              </Text>
            </View>
            <View
              style={{
                width: 1,
                flex: 1,
                backgroundColor: theme.colors.outlineVariant,
              }}
            />
          </View>

          {/* Team 2 */}
          <View
            style={{
              flex: 1,
              backgroundColor: TEAM2_COLOR + "0D",
              borderRadius: 10,
              padding: 10,
              gap: 8,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text
                variant="labelSmall"
                style={{
                  color: TEAM2_COLOR,
                  fontWeight: "700",
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                }}
              >
                Team 2
              </Text>
              {team2IsRepeat && (
                <View
                  testID={`stack-card-repeat-warning-${stack.id}-team2`}
                  accessibilityLabel="Repeat team from last match"
                >
                  <Icon
                    source="alert-circle"
                    size={14}
                    color={REPEAT_WARNING_COLOR}
                  />
                </View>
              )}
            </View>
            <PlayerAvatar
              slot={{
                containerId: stack.id,
                team: 2,
                index: 0,
                playerId: stack.team2.playerIds[0],
              }}
              onPlayerDrop={readOnly ? undefined : onPlayerDrop}
              playerId={stack.team2.playerIds[0]}
              getPlayerName={getPlayerName}
              getPlayerRating={getPlayerRating}
              getPlayerLastPlayed={getPlayerLastPlayed}
              longWaitMs={longWaitMs}
              isLocked={
                stack.team2.playerIds[0]
                  ? isPlayerLocked?.(stack.team2.playerIds[0])
                  : false
              }
              accentColor={TEAM2_COLOR}
              onPress={
                stack.team2.playerIds[0] && onPlayerPress
                  ? () => onPlayerPress(stack.team2.playerIds[0], 2)
                  : undefined
              }
            />
            <PlayerAvatar
              slot={{
                containerId: stack.id,
                team: 2,
                index: 1,
                playerId: stack.team2.playerIds[1],
              }}
              onPlayerDrop={readOnly ? undefined : onPlayerDrop}
              playerId={stack.team2.playerIds[1]}
              getPlayerName={getPlayerName}
              getPlayerRating={getPlayerRating}
              getPlayerLastPlayed={getPlayerLastPlayed}
              longWaitMs={longWaitMs}
              isLocked={
                stack.team2.playerIds[1]
                  ? isPlayerLocked?.(stack.team2.playerIds[1])
                  : false
              }
              accentColor={TEAM2_COLOR}
              onPress={
                stack.team2.playerIds[1] && onPlayerPress
                  ? () => onPlayerPress(stack.team2.playerIds[1], 2)
                  : undefined
              }
            />
          </View>
        </View>

        {/* Footer — hidden entirely in read-only (guest) mode. */}
        {!readOnly &&
          (courtName ? (
            <Chip
              compact
              icon="map-marker"
              style={{
                alignSelf: "flex-start",
                marginTop: 12,
                backgroundColor: theme.colors.secondaryContainer,
              }}
              textStyle={{
                color: theme.colors.onSecondaryContainer,
                fontSize: 12,
              }}
            >
              {courtName}
            </Chip>
          ) : (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginTop: 12,
              }}
            >
              {onAnnounce && (
                <IconButton
                  icon="bullhorn-outline"
                  mode="contained-tonal"
                  size={20}
                  onPress={onAnnounce}
                  disabled={!isFull}
                  style={{ margin: 0 }}
                  accessibilityLabel="Announce match"
                  testID={`stack-card-announce-${stack.id}`}
                />
              )}
              <Button
                mode={isFull ? "contained" : "outlined"}
                icon="map-marker-plus-outline"
                onPress={onMoveToCourt}
                // The outlined (not-full) variant has a 1px border; give the
                // contained one an invisible one so both cards are equally tall.
                style={[
                  { flex: 1 },
                  isFull && { borderWidth: 1, borderColor: "transparent" },
                ]}
                disabled={!isFull}
                testID={`stack-card-move-to-court-${stack.id}`}
              >
                Move to Court
              </Button>
            </View>
          ))}
      </View>
    </Card>
  );
}
