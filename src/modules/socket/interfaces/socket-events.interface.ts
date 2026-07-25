export enum SocketEvents {
  JOIN_SESSION = 'join-session',

  LEAVE_SESSION = 'leave-session',

  SESSION_STARTED = 'session-started',

  SESSION_ENDED = 'session-ended',

  ROUND_GENERATED = 'round-generated',

  MATCH_STARTED = 'match-started',

  SCORE_UPDATED = 'score-updated',

  MATCH_FINISHED = 'match-finished',

  NEXT_ROUND = 'next-round',

  COURT_REMATCH = 'court-rematch',

  PLAYER_AVAILABILITY_CHANGED = 'player-availability-changed',
}