export type UserRole = 'teacher' | 'stage' | 'player' | 'settings';

export type SessionStatus = 'LOBBY' | 'IN_PROGRESS' | 'ENDED';
export type PlayerConnectionStatus = 'ONLINE' | 'OFFLINE';

export interface ClassRecord {
  id: string;
  name: string;
  school_year: string;
  join_code: string;
  allow_self_enroll: number; // 0 or 1 in SQLite
  avatar_url?: string | null;
  is_deleted?: number;
  created_at: string;
  updated_at: string;
}

export interface StudentRecord {
  id: string;
  class_id: string;
  full_name: string;
  student_code: string | null;
  player_token: string;
  total_points: number;
  is_active: number;
  created_at: string;
}

export interface AchievementRecord {
  id: string;
  student_id: string;
  session_id: string | null;
  game_id: string;
  title: string;
  badge: string;
  created_at: string;
}

export interface ParsedQuestionCandidate {
  order_index: number;
  prompt: string;
  options: [string, string, string, string];
  correct_index: number | null;
  warnings: string[];
}

export interface GameSessionRecord {
  id: string;
  class_id: string;
  game_id: string;
  title: string;
  status: SessionStatus;
  started_at: string | null;
  ended_at: string | null;
}

export interface SessionPlayerSnapshot {
  studentId: string;
  fullName: string;
  pointsBefore: number;
  sessionPoints: number;
  totalPoints: number;
  connectionStatus: PlayerConnectionStatus;
  statusLabel: string;
  lastSeenAt: string;
}

export interface MinigameManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  cover?: string;
  hasStage: boolean;
  entrypoints: {
    settings: string;
    teacher: string;
    player: string;
    stage?: string;
  };
  isBuiltin?: boolean;
}

export interface LiveSessionState {
  session: GameSessionRecord;
  classInfo: ClassRecord;
  manifest: MinigameManifest;
  participants: SessionPlayerSnapshot[];
  onlineCount: number;
}

// ==========================================
// Host <-> Miniapp iframe postMessage Contract
// ==========================================

export type HostToMiniappMessage =
  | {
      type: 'MINIAPP_INIT';
      payload: {
        gameId: string;
        role: UserRole;
        sessionId: string | null;
        selfStudentId: string | null;
        selfFullName: string | null;
        participants: SessionPlayerSnapshot[];
        serverBase: string;
      };
    }
  | {
      type: 'MINIAPP_PARTICIPANTS';
      payload: {
        participants: SessionPlayerSnapshot[];
        onlineCount: number;
      };
    }
  | {
      type: 'MINIAPP_NET_EVENT';
      payload: {
        event: string;
        data: unknown;
        fromStudentId?: string;
      };
    }
  | {
      type: 'MINIAPP_API_RESPONSE';
      payload: {
        requestId: string;
        ok: boolean;
        data?: unknown;
        error?: string;
      };
    };

export type MiniappToHostMessage =
  | {
      type: 'MINIAPP_READY';
      payload: { gameId: string; role: UserRole };
    }
  | {
      type: 'MINIAPP_NET_SEND';
      payload: {
        target: 'broadcast' | 'teacher' | 'stage' | 'player';
        targetStudentId?: string;
        event: string;
        data: unknown;
      };
    }
  | {
      type: 'MINIAPP_API_CALL';
      payload: {
        requestId: string;
        method:
          | 'storage.get'
          | 'storage.set'
          | 'sql.exec'
          | 'sql.query'
          | 'host.addPoints'
          | 'host.grantAchievement'
          | 'host.writeHistoryLog'
          | 'host.setPlayerStatus';
        args: Record<string, unknown>;
      };
    };
