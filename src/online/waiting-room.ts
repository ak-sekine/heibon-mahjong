import { formatDate, t, type NoArgMessageKey } from '../i18n/index.ts';
import { environmentStorageKey } from '../environment.ts';
import {
  ONLINE_WS_PROTOCOL,
  type OnlineRoomSeat,
  type OnlineRoomState,
  type RoomActionPayload,
  type RoomActionResult,
  type RoomSocketError,
  type GameActionPayload,
} from './protocol.ts';
import { diagnosticLog } from './diagnostics.ts';
import { DEFAULT_GAME_RULES, rulesForFormat, type GameRules } from '../model/rules.ts';
import { openReadOnlyRules, RuleEditor, RulePreferences } from '../ui/rule-settings.ts';
import { GameRevisionTracker } from './game-revision-tracker.ts';

type RoomSeat = OnlineRoomSeat;
type RoomState = OnlineRoomState & { type?: string };
type RoomSession = {
  roomCode: string;
  participantToken: string;
  playerSeat: number;
  displayName: string;
  expiresAt: number;
};
type ApiRoomResponse = RoomSession & { seats: RoomSeat[]; createdAt?: number; format?: 'tonpu' | 'tonnan'; rules?: GameRules };
type PendingAction = {
  requestId: string;
  expectedRevision: number;
  payload: RoomActionPayload;
  sentGeneration: number | null;
  startedAt: number;
  sentAt: number | null;
};
type PendingGameAction = {
  requestId: string;
  expectedGameRevision: number;
  payload: GameActionPayload;
  sentGeneration: number | null;
  startedAt: number;
  sentAt: number | null;
  resultReceived: boolean;
  resultGameRevision: number | null;
  syncAttempts: number;
};
type SocketActionResult = RoomActionResult;
type SocketError = RoomSocketError;

const SESSION_KEY = environmentStorageKey('heibon-mahjong-online-session');
// Worker sends the action result immediately before its game-state broadcast.
// Allow the following WebSocket frame to arrive before asking for a snapshot.
const GAME_STATE_CONFIRMATION_GRACE_MS = 250;
// A read-only game-state request detects a transport that stays OPEN without
// making normal WebSocket close/error events observable. It is only used while
// the game is visible and active; action/sync paths keep priority over it.
const GAME_CONNECTION_PROBE_INTERVAL_MS = 10_000;
const GAME_CONNECTION_PROBE_TIMEOUT_MS = 5_000;
const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/u;
const SEAT_NAME_KEYS = ['wind.east', 'wind.south', 'wind.west', 'wind.north'] as const;
const roomErrorMessages = Object.fromEntries([
  'internal_error', 'invalid_rules', 'not_found', 'rate_limit_unavailable', 'room_create_failed',
  'invalid_request', 'invalid_join', 'invalid_room', 'room_exists', 'invalid_ticket',
  'origin_required', 'websocket_protocol_required', 'invalid_display_name', 'invalid_room_code',
  'room_not_found', 'room_expired', 'room_closed', 'room_finalized', 'room_full', 'unauthorized',
  'rate_limited',
].map(code => [code, `errors.http.${code}` as NoArgMessageKey])) as Record<string, NoArgMessageKey>;
const socketErrorMessages = Object.fromEntries([
  'invalid_message', 'invalid_json', 'message_too_large', 'rate_limited', 'request_id_reused',
  'revision_conflict', 'not_host', 'room_finalized', 'game_not_ended', 'already_finalized',
  'no_participants', 'player_disconnected', 'players_not_ready', 'stale_connection',
  'room_closed', 'unauthorized', 'already_started', 'game_not_started', 'game_not_playing',
  'round_not_ended', 'round_not_available', 'not_your_turn', 'invalid_action', 'invalid_option',
  'invalid_riichi', 'invalid_tsumo', 'invalid_kyuushu_kyuuhai', 'decision_pending',
  'stale_revision', 'stale_decision', 'already_responded', 'not_eligible', 'game_in_progress',
].map(code => [code, `errors.socket.${code}` as NoArgMessageKey])) as Record<string, NoArgMessageKey>;
const httpErrorKey = (code: string): NoArgMessageKey => code === 'network_error' ? 'online.http.network'
  : roomErrorMessages[code] ?? 'online.http.unknown';
const httpErrorMessage = (code: string): string => t(httpErrorKey(code));
const socketErrorMessage = (code: string, fallback: NoArgMessageKey): string => t(socketErrorMessages[code] ?? fallback);

class RoomApiError extends Error {
  constructor(message: string, readonly code: string, readonly status: number, readonly retryAfterMs?: number) {
    super(message);
    this.name = 'RoomApiError';
  }
}

export class OnlineWaitingRoom {
  private readonly createDialog = document.querySelector<HTMLDialogElement>('#online-create-dialog')!;
  private readonly joinDialog = document.querySelector<HTMLDialogElement>('#online-join-dialog')!;
  private readonly dialog = document.querySelector<HTMLDialogElement>('#online-dialog')!;
  private readonly status = document.querySelector<HTMLElement>('#online-status')!;
  private readonly exitNotice = document.querySelector<HTMLElement>('#online-exit-notice')!;
  private readonly createNameInput = document.querySelector<HTMLInputElement>('#online-create-name')!;
  private readonly joinNameInput = document.querySelector<HTMLInputElement>('#online-join-name')!;
  private readonly joinCodeInput = document.querySelector<HTMLInputElement>('#online-join-code')!;
  private readonly createButton = document.querySelector<HTMLButtonElement>('#online-create')!;
  private readonly joinButton = document.querySelector<HTMLButtonElement>('#online-join')!;
  private readonly createCancelButton = document.querySelector<HTMLButtonElement>('#online-create-cancel')!;
  private readonly joinCloseButton = document.querySelector<HTMLButtonElement>('#online-join-close')!;
  private readonly createMessage = document.querySelector<HTMLElement>('#online-create-message')!;
  private readonly joinMessage = document.querySelector<HTMLElement>('#online-join-message')!;
  private readonly connection = document.querySelector<HTMLElement>('#online-connection')!;
  private readonly seats = document.querySelector<HTMLOListElement>('#online-seats')!;
  private readonly codeOutput = document.querySelector<HTMLElement>('#online-room-code')!;
  private readonly expiryOutput = document.querySelector<HTMLElement>('#online-room-expiry')!;
  private readonly formatOutput = document.querySelector<HTMLElement>('#online-room-format')!;
  private readonly errorOutput = document.querySelector<HTMLElement>('#online-error')!;
  private readonly finalizedMessage = document.querySelector<HTMLElement>('#online-finalized-message')!;
  private readonly roomPanel = document.querySelector<HTMLElement>('#online-room')!;
  private readonly reconnectButton = document.querySelector<HTMLButtonElement>('#online-reconnect')!;
  private readonly readyButton = document.querySelector<HTMLButtonElement>('#online-ready')!;
  private readonly finalizeButton = document.querySelector<HTMLButtonElement>('#online-finalize')!;
  private readonly leaveButton = document.querySelector<HTMLButtonElement>('#online-leave')!;
  private readonly startGameButton = document.querySelector<HTMLButtonElement>('#online-start-game')!;
  private readonly confirmRulesButton = document.querySelector<HTMLButtonElement>('#online-confirm-rules')!;
  private readonly roomMenuItem = document.querySelector<HTMLButtonElement>('#menu-room')!;
  private readonly apiUrl: string;
  private statusMessage: (() => string) | null = null;
  private errorMessage: (() => string) | null = null;
  private connectionMessage: (() => string) | null = null;
  private readonly formMessageRenderers = new Map<HTMLElement, () => string>();
  private readonly onlineConfigIssue: 'missing' | 'invalid' | null;
  private session: RoomSession | null = null;
  private displayName = '';
  private roomRequestPending = false;
  private readonly restrictedFormMessages = new WeakSet<HTMLElement>();
  private state: RoomState | null = null;
  private readonly gameRevisions = new GameRevisionTracker();
  private socket: WebSocket | null = null;
  private connectGeneration = 0;
  private connectionPromise: Promise<void> | null = null;
  private reconnectTimer: number | null = null;
  private stableConnectionTimer: number | null = null;
  private stateSyncTimer: number | null = null;
  private stateSyncPending = false;
  private gameStateSyncTimer: number | null = null;
  private gameStateSyncPending = false;
  private gameConnectionProbeTimer: number | null = null;
  private gameConnectionProbePending = false;
  private ignoreCancelledGameConnectionProbeResponse = false;
  private gameActionStateTimer: number | null = null;
  private gameActionRetryAt = 0;
  private reconnectAttempt = 0;
  private automaticReconnectAllowed = true;
  private dialogWasClosedByUser = false;
  private pendingAction: PendingAction | null = null;
  private pendingActionTimer: number | null = null;
  private pendingGameAction: PendingGameAction | null = null;
  private pendingGameActionTimer: number | null = null;
  private exitNoticeTimer: number | null = null;
  private gameActive = false;
  private gameTerminated = false;
  private readonly onGameMessage: (message: Record<string, unknown>) => void;
  private readonly rulePreferences?: RulePreferences;
  private readonly ruleEditor?: RuleEditor;

  constructor(apiUrl: string | undefined, onGameMessage: (message: Record<string, unknown>) => void = () => {},
    rulePreferences?: RulePreferences) {
    this.rulePreferences = rulePreferences;
    if (rulePreferences) this.ruleEditor = new RuleEditor('#online-create-rules-editor', rulePreferences);
    this.apiUrl = (apiUrl ?? '').replace(/\/+$/u, '');
    this.onlineConfigIssue = !this.apiUrl ? 'missing' : !this.isSecureApiUrl(this.apiUrl) ? 'invalid' : null;
    this.onGameMessage = onGameMessage;
    document.querySelector<HTMLButtonElement>('#online-create-open')!.addEventListener('click', () => {
      this.rulePreferences?.resetToLastStarted();
      this.ruleEditor?.update();
      this.openEntryDialog(this.createDialog, this.createCancelButton);
    });
    document.querySelector<HTMLButtonElement>('#online-join-open')!.addEventListener('click', () => this.openEntryDialog(this.joinDialog, this.joinCloseButton));
    this.roomMenuItem.addEventListener('click', () => this.openRoomDialog());
    this.createCancelButton.addEventListener('click', () => this.closeEntryDialog(this.createDialog));
    this.joinCloseButton.addEventListener('click', () => this.closeEntryDialog(this.joinDialog));
    document.querySelector<HTMLButtonElement>('#online-close')!.addEventListener('click', () => this.closeDialog());
    this.dialog.addEventListener('close', () => {
      this.restoreMenuFocusIfNoDialogIsOpen();
    });
    this.createDialog.addEventListener('close', () => this.restoreMenuFocusIfNoDialogIsOpen());
    this.joinDialog.addEventListener('close', () => this.restoreMenuFocusIfNoDialogIsOpen());
    this.createDialog.addEventListener('cancel', event => { event.preventDefault(); this.closeEntryDialog(this.createDialog); });
    this.joinDialog.addEventListener('cancel', event => { event.preventDefault(); this.closeEntryDialog(this.joinDialog); });
    this.createNameInput.addEventListener('input', () => this.captureDisplayName(this.createNameInput));
    this.joinNameInput.addEventListener('input', () => this.captureDisplayName(this.joinNameInput));
    this.joinCodeInput.addEventListener('input', () => this.updateFormAvailability());
    this.displayName = '';
    this.syncDisplayNameFields(this.displayName);
    this.updateFormAvailability();
    document.querySelector<HTMLFormElement>('#online-create-form')!.addEventListener('submit', event => {
      event.preventDefault();
      void this.createRoom();
    });
    document.querySelector<HTMLFormElement>('#online-join-form')!.addEventListener('submit', event => {
      event.preventDefault();
      void this.joinRoom();
    });
    this.reconnectButton.addEventListener('click', () => {
      this.automaticReconnectAllowed = true;
      this.dialogWasClosedByUser = false;
      this.reconnectAttempt = 0;
      if (this.pendingGameAction) this.pendingGameAction.syncAttempts = 0;
      if (this.socket && this.socket.readyState < WebSocket.CLOSING) this.closeSocket();
      void this.connect();
    });
    this.readyButton.addEventListener('click', () => this.markReady());
    this.finalizeButton.addEventListener('click', () => this.sendAction({ type: 'finalize-seats' }));
    this.startGameButton.addEventListener('click', () => this.sendGameAction({ type: 'start-game' }, this.state?.gameRevision ?? 0));
    this.confirmRulesButton.addEventListener('click', () => {
      if (this.state) openReadOnlyRules(this.confirmRulesButton,
        this.state.rules ?? rulesForFormat(this.state.format));
    });
    this.leaveButton.addEventListener('click', () => this.leaveRoom());
    document.querySelector<HTMLButtonElement>('#online-copy-code')!.addEventListener('click', () => {
      void this.copyRoomCode();
    });
    this.dialog.addEventListener('cancel', event => { event.preventDefault(); this.closeDialog(); });
    window.addEventListener('online', () => this.resumeConnection());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.resumeConnection();
      else {
        this.clearReconnectTimer();
        this.clearStateSyncTimer();
        this.cancelGameConnectionProbe();
      }
    });
    window.addEventListener('pagehide', () => {
      diagnosticLog.flush();
      this.clearReconnectTimer();
      this.clearStableConnectionTimer();
      this.clearStateSyncTimer();
      this.clearGameStateSyncTimer();
      this.cancelGameConnectionProbe();
      this.clearPendingActionTimer();
      this.clearPendingGameActionTimer();
      this.connectGeneration++;
      const socket = this.socket;
      this.socket = null;
      if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'Page hidden');
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted && this.session && !this.dialogWasClosedByUser) {
        this.automaticReconnectAllowed = true;
        void this.connect();
      }
    });

    if (this.onlineConfigIssue) {
      this.updateFormAvailability();
      return;
    }
    this.restoreSession();
  }

  private isSecureApiUrl(value: string): boolean {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname));
    } catch {
      return false;
    }
  }

  private setStatus(message: string): void {
    this.statusMessage = null;
    this.status.textContent = message;
    this.status.hidden = !message;
  }

  private setStatusKey(key: NoArgMessageKey): void {
    this.setStatus(t(key));
    this.statusMessage = () => t(key);
  }

  private setError(message = ''): void {
    this.errorMessage = null;
    this.errorOutput.textContent = message;
    this.errorOutput.hidden = !message;
  }

  private setErrorKey(key: NoArgMessageKey): void {
    this.setErrorRendered(() => t(key));
  }

  private setErrorRendered(render: () => string): void {
    this.setError(render());
    this.errorMessage = render;
  }

  private setFormMessageKey(element: HTMLElement, key: NoArgMessageKey, restricted = false): void {
    const render = () => t(key);
    this.setFormMessage(element, render(), restricted);
    this.formMessageRenderers.set(element, render);
  }

  /** Repaint the current client view without altering room or game state. */
  refreshLanguage(): void {
    this.ruleEditor?.refreshLanguage();
    this.updateFormAvailability();
    for (const [element, render] of this.formMessageRenderers) element.textContent = render();
    if (this.state) this.renderState(this.state);
    else if (this.session) this.expiryOutput.textContent = formatDate(new Date(this.session.expiresAt));
    if (this.statusMessage) this.status.textContent = this.statusMessage();
    if (this.errorMessage) this.errorOutput.textContent = this.errorMessage();
    if (this.connectionMessage) this.connection.textContent = this.connectionMessage();
    if (!this.exitNotice.hidden) this.exitNotice.textContent = t('online.room.left');
  }

  private updateFormAvailability(): void {
    const validName = this.isValidDisplayName(this.displayName);
    const code = this.joinCodeInput.value.trim();
    const validCode = ROOM_CODE_PATTERN.test(code.toUpperCase());
    const blocked = Boolean(this.onlineConfigIssue || this.session || this.roomRequestPending);
    this.createButton.disabled = !validName || blocked;
    this.createCancelButton.disabled = this.roomRequestPending;
    this.ruleEditor?.setDisabled(Boolean(this.onlineConfigIssue || this.session || this.roomRequestPending));
    this.joinButton.disabled = !validName || !validCode || blocked;

    const restricted = Boolean(this.onlineConfigIssue || this.session || this.roomRequestPending);
    const message = this.onlineConfigIssue ? t(`online.config.${this.onlineConfigIssue}`) : this.session
      ? this.getActiveSessionMessage() : this.roomRequestPending ? t('online.form.pending') : '';
    if (restricted) {
      this.setFormMessage(this.createMessage, message, true);
      this.setFormMessage(this.joinMessage, message, true);
    } else {
      if (this.restrictedFormMessages.has(this.createMessage)) this.setFormMessage(this.createMessage, '');
      if (this.restrictedFormMessages.has(this.joinMessage)) this.setFormMessage(this.joinMessage, '');
    }
  }

  private isValidDisplayName(value: string): boolean {
    const length = value.trim().length;
    return length >= 1 && length <= 24;
  }

  private setFormMessage(element: HTMLElement, message: string, restricted = false): void {
    this.formMessageRenderers.delete(element);
    if (restricted) this.restrictedFormMessages.add(element);
    else this.restrictedFormMessages.delete(element);
    element.textContent = message;
    element.hidden = !message;
  }

  private syncDisplayNameFields(value: string): void {
    this.displayName = value;
    this.createNameInput.value = value;
    this.joinNameInput.value = value;
  }

  private rememberDisplayName(value: string): void {
    this.syncDisplayNameFields(value);
    this.updateFormAvailability();
  }

  private captureDisplayName(source: HTMLInputElement): void {
    this.displayName = source.value;
    if (source !== this.createNameInput) this.createNameInput.value = source.value;
    if (source !== this.joinNameInput) this.joinNameInput.value = source.value;
    this.updateFormAvailability();
  }

  private setConnection(message: string, state: 'connected' | 'notice' = 'notice'): void {
    this.connectionMessage = null;
    this.connection.textContent = message;
    this.connection.hidden = state === 'connected';
  }

  private setConnectionKey(key: NoArgMessageKey, state: 'connected' | 'notice' = 'notice'): void {
    this.setConnection(t(key), state);
    this.connectionMessage = () => t(key);
  }

  private openEntryDialog(dialog: HTMLDialogElement, closeButton: HTMLButtonElement): void {
    this.clearExitNotice();
    this.syncDisplayNameFields(this.displayName);
    this.updateFormAvailability();
    const restrictedMessage = this.onlineConfigIssue ? t(`online.config.${this.onlineConfigIssue}`) : this.session ? this.getActiveSessionMessage() : '';
    if (dialog === this.createDialog) this.setFormMessage(this.createMessage, restrictedMessage, Boolean(this.onlineConfigIssue || this.session));
    else this.setFormMessage(this.joinMessage, restrictedMessage, Boolean(this.onlineConfigIssue || this.session));
    if (!dialog.open) dialog.showModal();
    closeButton.focus({ preventScroll: true });
  }

  private getActiveSessionMessage(): string {
    return t('online.form.activeSession');
  }

  private closeEntryDialog(dialog: HTMLDialogElement): void {
    if (!dialog.open) return;
    if (dialog === this.createDialog) {
      this.rulePreferences?.resetToLastStarted();
      this.ruleEditor?.update();
    }
    dialog.close();
    this.restoreMenuFocusIfNoDialogIsOpen();
  }

  private openRoomDialog(): void {
    if (!this.session) return;
    this.dialogWasClosedByUser = false;
    this.automaticReconnectAllowed = true;
    if (!this.dialog.open) this.dialog.showModal();
    if (this.session && !this.isSocketOpen()) void this.connect();
  }

  private validatedDisplayName(input: HTMLInputElement, message: HTMLElement): string | null {
    const name = input.value.trim();
    if (!this.isValidDisplayName(name)) {
      this.setFormMessageKey(message, 'online.form.nameInvalid');
      input.focus({ preventScroll: true });
      return null;
    }
    return name;
  }

  private syncRoomMenu(): void {
    this.roomMenuItem.hidden = !this.session;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.apiUrl}${path}`, { ...init, cache: 'no-store' });
    } catch {
      throw new RoomApiError(t('online.http.network'), 'network_error', 0);
    }
    let body: Record<string, unknown> = {};
    try { body = await response.json() as Record<string, unknown>; } catch { /* Use a generic failure message. */ }
    if (!response.ok) {
      const code = typeof body.error === 'string' ? body.error : '';
      const retryHeader = Number(response.headers.get('Retry-After') ?? 0);
      const retryAfterMs = Number.isFinite(body.retryAfterMs)
        ? Number(body.retryAfterMs)
        : Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader * 1000 : undefined;
      throw new RoomApiError(httpErrorMessage(code), code, response.status, retryAfterMs);
    }
    return body as T;
  }

  private async createRoom(): Promise<void> {
    const name = this.validatedDisplayName(this.createNameInput, this.createMessage);
    if (name === null) return;
    if (this.onlineConfigIssue || this.session || this.roomRequestPending) {
      this.updateFormAvailability();
      return;
    }
    this.roomRequestPending = true;
    const selectedRules = this.rulePreferences?.current ?? DEFAULT_GAME_RULES;
    this.setFormMessageKey(this.createMessage, 'online.room.creating');
    this.updateFormAvailability();
    try {
      const result = await this.request<ApiRoomResponse>('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: name, rules: selectedRules, format: selectedRules.matchFormat }),
      });
      this.rulePreferences?.acceptedStart(result.rules ?? rulesForFormat(result.format ?? selectedRules.matchFormat));
      this.closeEntryDialog(this.createDialog);
      this.setSession(result, name, '');
      await this.connect();
    } catch (error) {
        this.setFormMessageKey(this.createMessage, error instanceof RoomApiError ? httpErrorKey(error.code) : 'online.room.createFailed');
    } finally {
      this.roomRequestPending = false;
      this.updateFormAvailability();
    }
  }

  private async joinRoom(): Promise<void> {
    const name = this.validatedDisplayName(this.joinNameInput, this.joinMessage);
    if (name === null) return;
    const code = this.joinCodeInput.value.trim().toUpperCase();
    if (!ROOM_CODE_PATTERN.test(code)) {
      this.setFormMessageKey(this.joinMessage, 'online.form.codeInvalid');
      this.joinCodeInput.focus({ preventScroll: true });
      return;
    }
    if (this.onlineConfigIssue || this.session || this.roomRequestPending) {
      this.updateFormAvailability();
      return;
    }
    this.roomRequestPending = true;
    this.setFormMessageKey(this.joinMessage, 'online.room.joining');
    this.updateFormAvailability();
    try {
      const result = await this.request<ApiRoomResponse>(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: name }),
      });
      this.closeEntryDialog(this.joinDialog);
      this.setSession(result, name, '', 'online.room.joined');
      await this.connect();
    } catch (error) {
      this.setFormMessageKey(this.joinMessage, error instanceof RoomApiError ? httpErrorKey(error.code) : 'online.room.joinFailed');
    } finally {
      this.roomRequestPending = false;
      this.updateFormAvailability();
    }
  }

  private setSession(result: ApiRoomResponse, displayName: string, message: string, messageKey?: NoArgMessageKey): void {
    this.session = {
      roomCode: result.roomCode,
      participantToken: result.participantToken,
      playerSeat: result.playerSeat,
      displayName,
      expiresAt: result.expiresAt,
    };
    this.state = null;
    this.gameRevisions.clear();
    this.gameRevisions.enterRoom(result.roomCode);
    this.gameActionRetryAt = 0;
    this.clearPendingGameActionTimer();
    this.clearGameActionStateTimer();
    this.pendingGameAction = null;
    this.clearGameStateSyncTimer();
    this.gameStateSyncPending = false;
    this.automaticReconnectAllowed = true;
    this.dialogWasClosedByUser = false;
    this.pendingAction = null;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
    this.syncRoomMenu();
    this.rememberDisplayName(displayName);
    this.roomPanel.hidden = false;
    this.codeOutput.textContent = result.roomCode;
    this.expiryOutput.textContent = formatDate(new Date(result.expiresAt));
    this.finalizedMessage.hidden = true;
    this.setError();
    if (messageKey) this.setStatusKey(messageKey);
    else this.setStatus(message);
    if (!this.dialog.open) this.dialog.showModal();
    this.renderControls();
    this.updateFormAvailability();
  }

  private restoreSession(): void {
    try {
      const value = sessionStorage.getItem(SESSION_KEY);
      if (!value) return;
      const session = JSON.parse(value) as RoomSession;
      if (!session || !ROOM_CODE_PATTERN.test(session.roomCode) ||
          !/^[a-f0-9]{64}$/u.test(session.participantToken) ||
          !Number.isInteger(session.playerSeat) || session.playerSeat < 0 || session.playerSeat > 3 ||
          typeof session.displayName !== 'string' || !Number.isSafeInteger(session.expiresAt) || session.expiresAt <= Date.now()) {
        sessionStorage.removeItem(SESSION_KEY);
        return;
      }
      this.session = session;
      this.gameRevisions.clear();
      this.gameRevisions.enterRoom(session.roomCode);
      this.syncRoomMenu();
      this.rememberDisplayName(this.displayName || session.displayName);
      this.roomPanel.hidden = false;
      this.codeOutput.textContent = session.roomCode;
      this.expiryOutput.textContent = formatDate(new Date(session.expiresAt));
      this.automaticReconnectAllowed = true;
      void this.connect();
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
    }
  }

  private async connect(): Promise<void> {
    if (this.connectionPromise) return this.connectionPromise;
    if (this.socket && this.socket.readyState < WebSocket.CLOSING) return;
    this.clearReconnectTimer();
    this.clearStableConnectionTimer();
    this.clearStateSyncTimer();
    this.clearGameStateSyncTimer();
    this.clearGameActionStateTimer();
    const session = this.session;
    if (!session) return;
    if (session.expiresAt <= Date.now()) {
        this.finishSessionKey('online.room.expired');
      return;
    }
    const generation = ++this.connectGeneration;
    diagnosticLog.record('INFO', this.reconnectAttempt > 0 ? 'reconnect_started' : 'websocket_connect_started', { connectionGeneration: generation, attempt: this.reconnectAttempt });
    this.closeSocket(false);
    this.reconnectButton.hidden = true;
    this.setConnectionKey('online.connection.connecting');
    this.renderControls();
    const task = this.establishConnection(session, generation);
    this.connectionPromise = task;
    try {
      await task;
    } finally {
      if (this.connectionPromise === task) this.connectionPromise = null;
    }
  }

  private async establishConnection(session: RoomSession, generation: number): Promise<void> {
    try {
      const response = await this.request<{ ticket: string }>(`/api/rooms/${session.roomCode}/ticket`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.participantToken}` },
      });
      if (generation !== this.connectGeneration || this.session !== session) return;
      const wsUrl = new URL(`${this.apiUrl}/api/rooms/${session.roomCode}/socket`);
      wsUrl.protocol = wsUrl.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(wsUrl, [ONLINE_WS_PROTOCOL, `ticket.${response.ticket}`]);
      this.socket = socket;
      socket.addEventListener('open', () => {
        if (!this.isCurrentSocket(socket, generation)) return;
        diagnosticLog.record('INFO', this.reconnectAttempt > 0 ? 'reconnect_succeeded' : 'websocket_connected', { connectionGeneration: generation });
        this.stableConnectionTimer = window.setTimeout(() => {
          this.stableConnectionTimer = null;
          if (this.isCurrentSocket(socket, generation)) this.reconnectAttempt = 0;
        }, 30_000);
        this.reconnectButton.hidden = true;
        this.setConnectionKey('online.connection.syncing');
        this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.game.syncing' });
        if (this.pendingGameAction?.resultReceived) {
          if (this.pendingGameAction.syncAttempts < 2) this.armPendingGameStateConfirmation(this.pendingGameAction, 'reconnected_action_confirmation');
        } else if (this.pendingGameAction && this.pendingGameActionTimer === null) this.armPendingGameActionTimer();
      });
      socket.addEventListener('message', event => {
        if (!this.isCurrentSocket(socket, generation) || typeof event.data !== 'string') return;
        this.receiveMessage(socket, generation, event.data);
      });
      socket.addEventListener('close', event => {
        if (!this.isCurrentSocket(socket, generation)) return;
        this.clearStableConnectionTimer();
        this.clearStateSyncTimer();
        this.clearGameStateSyncTimer();
        this.cancelGameConnectionProbe();
        this.clearGameActionStateTimer();
        this.gameStateSyncPending = false;
        this.socket = null;
        this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.game.connectionLost' });
        diagnosticLog.record('WARN', 'websocket_disconnected', { connectionGeneration: generation, closeCode: event.code });
        if (event.code === 4001) {
          this.automaticReconnectAllowed = false;
          this.reconnectButton.hidden = false;
          this.setConnectionKey('online.connection.replaced');
          this.renderControls();
          return;
        }
        if (event.code === 4002) {
          this.finishSessionKey('online.room.closedOrExpired');
          return;
        }
        if (event.code === 4003) {
          this.finishSessionKey('online.room.left');
          return;
        }
        this.setConnectionKey('online.connection.disconnected');
        this.renderControls();
        this.scheduleReconnect();
      });
      socket.addEventListener('error', () => {
        diagnosticLog.record('ERROR', 'websocket_error', { connectionGeneration: generation });
        if (this.isCurrentSocket(socket, generation)) {
          this.setConnectionKey('online.connection.retrying');
          this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.game.connectionProblem' });
        }
      });
    } catch (error) {
      if (generation !== this.connectGeneration) return;
      diagnosticLog.record('ERROR', 'websocket_connect_failed', { connectionGeneration: generation, errorCode: error instanceof RoomApiError ? error.code : 'connection_failed' });
      if (error instanceof RoomApiError && (error.code === 'unauthorized' || error.code === 'room_closed' || error.code === 'room_expired')) {
        this.finishSessionKey(httpErrorKey(error.code));
        return;
      }
      if (error instanceof RoomApiError) this.setConnectionKey(httpErrorKey(error.code));
      else this.setConnectionKey('online.connection.retryFailed');
      const retryAfter = error instanceof RoomApiError ? error.retryAfterMs : undefined;
      this.scheduleReconnect(retryAfter);
    }
  }

  private isCurrentSocket(socket: WebSocket, generation: number): boolean {
    return this.socket === socket && this.connectGeneration === generation;
  }

  private receiveMessage(socket: WebSocket, generation: number, serialized: string): void {
    let message: Record<string, unknown>;
    try {
      const value: unknown = JSON.parse(serialized);
      if (!value || typeof value !== 'object' || Array.isArray(value)) return;
      message = value as Record<string, unknown>;
    } catch {
      return;
    }
    if (message.type === 'room-state' || message.type === 'room_state') {
      const roomState = this.normalizeState(message);
      if (!roomState || roomState.roomCode !== this.session?.roomCode) return;
      this.clearStateSyncTimer();
      if (this.stateSyncPending) diagnosticLog.record('INFO', 'room_state_sync_response_received', { revision: roomState.revision });
      this.stateSyncPending = false;
      diagnosticLog.record('INFO', 'room_state_updated', { revision: roomState.revision });
      this.setConnectionKey('online.connection.connected', 'connected');
      this.renderState(roomState);
      if (roomState.rematchWaiting) {
        this.gameActive = false;
        this.gameTerminated = true;
        this.cancelGameConnectionProbe();
        this.onGameMessage({ type: 'online-rematch-preparing' });
        this.renderControls();
        if (!this.dialog.open) this.dialog.showModal();
      }
      if (this.pendingAction) this.sendPendingAction(socket, generation);
      if (roomState.status === 'closed') this.finishSessionKey('online.room.closed');
      else this.resumeGameConnectionProbe();
      return;
    }
    if (message.type === 'game-started' || message.type === 'game-state' ||
        message.type === 'round-ended' || message.type === 'match-ended' ||
        message.type === 'game-aborted' || message.type === 'game-error') {
      this.gameActive = true;
      const viewStatus = message.view && typeof message.view === 'object'
        ? (message.view as Record<string, unknown>).status : undefined;
      this.gameTerminated = message.type === 'game-aborted' || message.type === 'match-ended' ||
        viewStatus === 'aborted' || viewStatus === 'match-ended';
      if (this.gameTerminated || message.type === 'round-ended' || message.type === 'game-error') {
        this.cancelGameConnectionProbe();
      }
      const gameView = message.view && typeof message.view === 'object' ? message.view as Record<string, unknown> : null;
      const gameRevision = Number.isSafeInteger(gameView?.gameRevision) ? gameView?.gameRevision as number : undefined;
      const gameRoomCode = typeof gameView?.roomCode === 'string' ? gameView.roomCode : null;
      if ((message.type === 'game-started' || message.type === 'game-state') &&
          (gameRevision === undefined || gameRoomCode !== this.session?.roomCode)) {
        diagnosticLog.record('WARN', 'invalid_game_state_ignored', { messageType: message.type });
        return;
      }
      const ignoredCancelledProbeResponse = message.type === 'game-state' && this.ignoreCancelledGameConnectionProbeResponse;
      if (ignoredCancelledProbeResponse) this.ignoreCancelledGameConnectionProbeResponse = false;
      const syncWasPending = message.type === 'game-state' && this.gameStateSyncPending && !ignoredCancelledProbeResponse;
      let stateRevisionAccepted = true;
      if (gameRevision !== undefined && gameRoomCode !== null) {
        if (message.type === 'game-started') this.gameRevisions.startMatch(gameRoomCode, gameRevision);
        else if (message.type === 'game-state') stateRevisionAccepted = this.gameRevisions.observe(gameRoomCode, gameRevision);
      }
      diagnosticLog.record('INFO', message.type === 'game-state' ? 'game_state_updated' : message.type, { gameRevision });
      if (message.type === 'game-state') {
        if (!ignoredCancelledProbeResponse) this.clearGameStateSyncTimer();
        if (this.gameConnectionProbePending) {
          this.gameConnectionProbePending = false;
          diagnosticLog.record('INFO', 'game_connection_probe_succeeded', { source: 'periodic_probe', gameRevision });
        }
        if (!ignoredCancelledProbeResponse) {
          this.clearGameConnectionProbeTimer();
          if (this.gameStateSyncPending) diagnosticLog.record('INFO', 'game_state_sync_response_received', { gameRevision });
          this.gameStateSyncPending = false;
        }
      }
      if (message.type === 'game-state' && !stateRevisionAccepted) {
        diagnosticLog.record('WARN', 'stale_game_state_ignored', { gameRevision, latestGameRevision: this.gameRevisions.latest });
        if (syncWasPending) this.reconnectAfterStaleGameState();
        else this.resumeGameConnectionProbe();
        return;
      }
      this.onGameMessage(message);
      if (message.type === 'game-started' && this.dialog.open) this.dialog.close();
      if (message.type === 'game-state' && this.pendingGameAction) {
        const pending = this.pendingGameAction;
        if (pending.resultReceived) {
          if (pending.resultGameRevision === null && syncWasPending) {
            this.clearGameActionStateTimer();
            this.pendingGameAction = null;
            this.clearPendingGameActionTimer();
            diagnosticLog.record('INFO', 'operation_wait_released', { actionType: pending.payload.type, requestId: pending.requestId });
            this.setError();
            this.onGameMessage({ type: 'game-action-state-confirmed', requestId: pending.requestId });
          } else if (pending.resultGameRevision !== null && this.gameRevisions.latest >= pending.resultGameRevision) {
            this.clearGameActionStateTimer();
            this.pendingGameAction = null;
            this.clearPendingGameActionTimer();
            diagnosticLog.record('INFO', 'operation_wait_released', { actionType: pending.payload.type, requestId: pending.requestId, gameRevision: pending.resultGameRevision });
            this.setError();
            this.renderControls();
          } else if (syncWasPending) {
            this.reconnectAfterStaleGameState();
          }
        } else {
          this.sendPendingGameAction(socket, generation);
        }
      }
      this.renderControls();
      if ((message.type === 'game-started' || message.type === 'game-state') && this.gameActive && !this.gameTerminated) {
        this.resumeGameConnectionProbe();
      }
      return;
    }
    if (message.type === 'seat-taken-over') {
      this.onGameMessage(message);
      return;
    }
    if (message.type === 'action-result') {
      diagnosticLog.record(message.ok === false ? 'WARN' : 'INFO', 'server_action_result_received', { requestId: typeof message.requestId === 'string' ? message.requestId : undefined, result: message.ok === false ? 'rejected' : 'accepted', errorCode: typeof message.code === 'string' ? message.code : undefined, revision: Number.isSafeInteger(message.revision) ? message.revision as number : undefined });
      this.receiveActionResult(message as unknown as SocketActionResult);
      return;
    }
    if (message.type === 'game-action-result') {
      diagnosticLog.record(message.ok === false ? 'WARN' : 'INFO', 'server_game_action_result_received', { requestId: typeof message.requestId === 'string' ? message.requestId : undefined, result: message.ok === false ? 'rejected' : 'accepted', errorCode: typeof message.code === 'string' ? message.code : undefined, gameRevision: Number.isSafeInteger(message.gameRevision) ? message.gameRevision as number : undefined });
      this.receiveGameActionResult(message);
      return;
    }
    if (message.type === 'room-closed') {
      this.finishSessionKey('online.room.closed');
      return;
    }
    if (message.type === 'error') this.receiveSocketError(message as unknown as SocketError);
  }

  private normalizeState(message: Record<string, unknown>): RoomState | null {
    if (typeof message.roomCode !== 'string' ||
        (message.status !== 'waiting' && message.status !== 'finalized' && message.status !== 'closed') ||
        !Number.isSafeInteger(message.revision) || (message.gameRevision !== undefined && !Number.isSafeInteger(message.gameRevision)) || !Number.isSafeInteger(message.createdAt) ||
        !Number.isSafeInteger(message.expiresAt) || !Array.isArray(message.seats) || message.seats.length !== 4) return null;
    const seats: RoomSeat[] = [];
    for (const value of message.seats) {
      if (!value || typeof value !== 'object') return null;
      const seat = value as Record<string, unknown>;
      if (!Number.isInteger(seat.seat) || (seat.seat as number) < 0 || (seat.seat as number) > 3 ||
          (seat.gameSeat !== null && (!Number.isInteger(seat.gameSeat) || (seat.gameSeat as number) < 0 || (seat.gameSeat as number) > 3)) ||
          !['human', 'cpu', 'empty'].includes(String(seat.kind)) ||
          (seat.name !== null && typeof seat.name !== 'string') || typeof seat.connected !== 'boolean' ||
          typeof seat.ready !== 'boolean' || typeof seat.isHost !== 'boolean') return null;
      seats.push(seat as unknown as RoomSeat);
    }
    if (new Set(seats.map(seat => seat.seat)).size !== 4 ||
        ![0, 1, 2, 3].every(seat => seats.some(value => value.seat === seat)) ||
        (message.hostSeat !== null && (!Number.isInteger(message.hostSeat) || (message.hostSeat as number) < 0 || (message.hostSeat as number) > 3)) ||
        !Number.isFinite(message.createdAt) || !Number.isFinite(message.expiresAt)) return null;
    const assignedSeats = seats.map(seat => seat.gameSeat).filter((seat): seat is number => seat !== null);
    if (((message.status === 'waiting' || message.rematchWaiting === true) && assignedSeats.length !== 0) ||
        (message.rematchWaiting !== undefined && typeof message.rematchWaiting !== 'boolean') ||
        (assignedSeats.length !== 0 && assignedSeats.length !== 4) ||
        new Set(assignedSeats).size !== assignedSeats.length) return null;
    return { ...message, gameRevision: Number.isSafeInteger(message.gameRevision) ? message.gameRevision as number : 0 } as unknown as RoomState;
  }

  private renderState(state: RoomState): void {
    if (this.state && state.revision < this.state.revision) return;
    this.state = state;
    const assigned = state.status === 'finalized' && state.seats.every(seat => seat.gameSeat !== null);
    this.seats.dataset.assigned = String(assigned);
    const rows = assigned
      ? [...state.seats].sort((first, second) => first.gameSeat! - second.gameSeat!)
      : [...state.seats].sort((first, second) => first.seat - second.seat);
    this.seats.replaceChildren();
    for (const participant of rows) {
      const item = document.createElement('li');
      item.dataset.kind = participant.kind;
      const wind = document.createElement('span');
      wind.className = 'online-seat-wind';
      wind.textContent = assigned && participant.gameSeat !== null ? t(SEAT_NAME_KEYS[participant.gameSeat]) : '';
      wind.hidden = !assigned;
      const content = document.createElement('div');
      content.className = 'online-seat-content';
      if (participant.kind === 'empty') {
        content.classList.add('is-empty');
        content.textContent = t('online.seat.empty');
      } else {
        const playerLine = document.createElement('div');
        playerLine.className = 'online-seat-player-line';
        const name = document.createElement('span');
        name.className = 'online-seat-name';
        name.textContent = participant.name ?? (participant.kind === 'cpu' ? 'CPU' : t('online.seat.participant'));
        name.title = name.textContent;
        const roles = [
          participant.seat === this.session?.playerSeat && participant.kind === 'human' ? t('player.self') : '',
          participant.isHost ? t('online.seat.host') : '',
        ].filter(Boolean);
        playerLine.append(name);
        if (roles.length) {
          const role = document.createElement('span');
          role.className = 'online-seat-role';
          role.textContent = t('online.seat.roles', { roles: roles.join(t('online.seat.roleSeparator')) });
          playerLine.append(role);
        }
        content.append(playerLine);
        if (participant.kind === 'human') {
          const status = document.createElement('span');
          status.className = 'online-seat-status';
          status.textContent = t('online.seat.status', { connection: participant.connected ? t('online.seat.connected') : t('online.seat.disconnected'), readiness: participant.ready ? t('online.seat.ready') : t('online.seat.notReady') });
          content.append(status);
        }
      }
      item.append(wind, content);
      this.seats.append(item);
    }
    this.codeOutput.textContent = state.roomCode;
    this.expiryOutput.textContent = formatDate(new Date(state.expiresAt));
    this.formatOutput.textContent = t('online.room.format', { format: state.format === 'tonnan' ? t('result.match.tonnan') : t('result.match.tonpu') });
    this.finalizedMessage.hidden = state.status !== 'finalized' || !state.rematchWaiting;
    this.finalizedMessage.textContent = state.rematchWaiting
      ? t('online.room.rematchPreparing')
      : t('online.room.seatsFinalized.host');
    if (state.rematchWaiting) {
      this.setStatusKey('online.room.rematchWaiting');
    } else if (state.status === 'finalized') {
      if (this.gameActive || (state.gameRevision ?? 0) > 0) {
        this.setStatusKey('online.room.inProgress');
      } else {
        const humans = state.seats.filter(seat => seat.kind === 'human');
        const self = humans.find(seat => seat.seat === this.session?.playerSeat);
        if (self && !self.ready) this.setStatusKey('online.room.selfNotReady');
        else if (humans.some(seat => !seat.connected)) this.setStatusKey('online.room.waitReconnect');
        else if (humans.some(seat => !seat.ready)) this.setStatusKey('online.room.waitReady');
        else this.setStatusKey(self?.isHost ? 'online.room.seatsFinalized.host' : 'online.room.waitHost');
      }
    }
    this.roomPanel.hidden = false;
    this.confirmRulesButton.hidden = state.status === 'closed';
    this.renderControls();
  }

  private renderControls(): void {
    const session = this.session;
    const state = this.state;
    const self = state?.seats.find(seat => seat.seat === session?.playerSeat && seat.kind === 'human');
    const humans = state?.seats.filter(seat => seat.kind === 'human') ?? [];
    const allReady = humans.length > 0 && humans.every(seat => seat.connected && seat.ready);
    const pending = this.pendingAction !== null || this.pendingGameAction !== null;
    const socketConnected = this.isSocketOpen();
    const readyPhase = state?.status === 'waiting' || state?.rematchWaiting === true ||
      (state?.status === 'finalized' && !this.gameActive && (state.gameRevision ?? 0) === 0);
    this.readyButton.hidden = !self || !readyPhase || self.ready;
    this.readyButton.textContent = t('online.seat.ready');
    this.readyButton.disabled = pending || !self?.connected || !socketConnected;
    this.readyButton.setAttribute('aria-pressed', 'false');
    this.setBusy(this.readyButton, this.pendingAction?.payload.type === 'set-ready');
    this.finalizeButton.hidden = !self?.isHost || state?.status !== 'waiting' || !self || !self.ready;
    this.finalizeButton.disabled = pending || !socketConnected || !allReady;
    this.setBusy(this.finalizeButton, this.pendingAction?.payload.type === 'finalize-seats');
    const allHumansConnected = humans.length > 0 && humans.every(seat => seat.connected);
    const startable = !this.gameActive && (state?.rematchWaiting === true || (state?.gameRevision ?? 0) === 0);
    this.startGameButton.hidden = !self?.isHost || state?.status !== 'finalized' || !startable || !self.ready;
    this.startGameButton.disabled = pending || !socketConnected || !allReady || !allHumansConnected;
    this.setBusy(this.startGameButton, this.pendingGameAction?.payload.type === 'start-game');
    this.leaveButton.hidden = !session || state?.status === 'closed';
    this.leaveButton.disabled = pending || !socketConnected;
    this.setBusy(this.leaveButton, this.pendingAction?.payload.type === 'leave-room');
    if (this.socket?.readyState === WebSocket.OPEN &&
        !(this.pendingGameAction && this.pendingGameAction.syncAttempts >= 2)) this.reconnectButton.hidden = true;
  }

  private setBusy(button: HTMLButtonElement, busy: boolean): void {
    if (busy) button.setAttribute('aria-busy', 'true');
    else button.removeAttribute('aria-busy');
  }

  private markReady(): void {
    const self = this.state?.seats.find(seat => seat.seat === this.session?.playerSeat && seat.kind === 'human');
    if (!self || self.ready) return;
    this.sendAction({ type: 'set-ready', ready: true });
  }

  private sendAction(payload: RoomActionPayload): void {
    if (!this.session || !this.state || !this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.setErrorKey('online.action.noConnection');
      return;
    }
    if (this.pendingAction || this.pendingGameAction) return;
    this.cancelGameConnectionProbeForReason(true);
    this.setError();
    const pending: PendingAction = {
      requestId: crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      expectedRevision: this.state.revision,
      payload,
      sentGeneration: null,
      startedAt: Date.now(), sentAt: null,
    };
    this.pendingAction = pending;
    diagnosticLog.record('INFO', 'room_action_accepted', { actionType: payload.type, requestId: pending.requestId, revision: this.state.revision });
    this.renderControls();
    this.sendPendingAction(this.socket, this.connectGeneration);
  }

  sendGameAction(payload: GameActionPayload, expectedGameRevision: number,
    requestId: string = crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`): boolean {
    if (!this.session || !this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.setErrorKey('online.action.noConnection');
      this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.action.reconnecting' });
      if (this.session && this.automaticReconnectAllowed) this.scheduleReconnect();
      return false;
    }
    if (Date.now() < this.gameActionRetryAt) {
      this.setErrorRendered(() => this.rateLimitMessage(this.gameActionRetryAt - Date.now()));
      return false;
    }
    if (this.pendingAction || this.pendingGameAction) return false;
    this.cancelGameConnectionProbeForReason(true);
    this.setError();
    const pending: PendingGameAction = {
      requestId,
      expectedGameRevision,
      payload,
      sentGeneration: null,
      startedAt: Date.now(), sentAt: null,
      resultReceived: false,
      resultGameRevision: null,
      syncAttempts: 0,
    };
    this.pendingGameAction = pending;
    diagnosticLog.record('INFO', 'game_action_accepted', { actionType: payload.type, requestId: pending.requestId, gameRevision: expectedGameRevision });
    diagnosticLog.record('INFO', 'operation_wait_started', { actionType: payload.type, requestId: pending.requestId, gameRevision: expectedGameRevision });
    this.renderControls();
    return this.sendPendingGameAction(this.socket, this.connectGeneration);
  }

  prepareRematch(): void {
    this.sendAction({ type: 'prepare-rematch' });
  }

  private sendPendingAction(socket: WebSocket, generation: number): void {
    const pending = this.pendingAction;
    if (!pending || pending.sentGeneration === generation || socket.readyState !== WebSocket.OPEN) return;
    pending.sentGeneration = generation;
    pending.sentAt = Date.now();
    try { socket.send(JSON.stringify({ ...pending.payload, requestId: pending.requestId, expectedRevision: pending.expectedRevision })); }
    catch (error) { diagnosticLog.record('ERROR', 'action_send_failed', { actionType: pending.payload.type, requestId: pending.requestId, revision: pending.expectedRevision, errorCode: 'send_failed' }); throw error; }
    diagnosticLog.record('INFO', 'action_sent', { actionType: pending.payload.type, requestId: pending.requestId, revision: pending.expectedRevision });
    this.armPendingActionTimer();
  }

  private sendPendingGameAction(socket: WebSocket, generation: number): boolean {
    const pending = this.pendingGameAction;
    if (!pending || pending.sentGeneration === generation || socket.readyState !== WebSocket.OPEN) return false;
    pending.sentGeneration = generation;
    pending.sentAt = Date.now();
    try { socket.send(JSON.stringify({ ...pending.payload, requestId: pending.requestId,
      expectedGameRevision: pending.expectedGameRevision })); }
    catch {
      diagnosticLog.record('ERROR', 'game_action_send_failed', { actionType: pending.payload.type, requestId: pending.requestId, gameRevision: pending.expectedGameRevision, errorCode: 'send_failed' });
      pending.sentGeneration = null;
      this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.action.retrySameId' });
      this.setErrorKey('online.action.checkSameId');
      this.setConnectionKey('online.connection.action_unconfirmed');
      this.closeSocket();
      this.renderControls();
      this.scheduleReconnect();
      return true;
    }
    diagnosticLog.record('INFO', 'game_action_sent', { actionType: pending.payload.type, requestId: pending.requestId, gameRevision: pending.expectedGameRevision });
    if (this.pendingGameAction === pending) this.armPendingGameActionTimer();
    return true;
  }

  private armPendingActionTimer(): void {
    this.clearPendingActionTimer();
    this.pendingActionTimer = window.setTimeout(() => {
      this.pendingActionTimer = null;
      if (!this.pendingAction) return;
      diagnosticLog.record('ERROR', 'action_response_timeout', { actionType: this.pendingAction.payload.type, requestId: this.pendingAction.requestId, revision: this.pendingAction.expectedRevision, durationMs: Date.now() - (this.pendingAction.sentAt ?? this.pendingAction.startedAt) });
      this.setErrorKey('online.action.waitResponse');
      diagnosticLog.record('WARN', 'room_state_sync_requested', { source: 'action_timeout' });
      this.stateSyncPending = true;
      this.socket?.send(JSON.stringify({ type: 'request-state' }));
    }, 15_000);
  }

  private armPendingGameActionTimer(): void {
    this.clearPendingGameActionTimer();
    this.pendingGameActionTimer = window.setTimeout(() => {
      this.pendingGameActionTimer = null;
      if (!this.pendingGameAction) return;
      diagnosticLog.record('ERROR', 'game_action_response_timeout', { actionType: this.pendingGameAction.payload.type, requestId: this.pendingGameAction.requestId, gameRevision: this.pendingGameAction.expectedGameRevision, durationMs: Date.now() - (this.pendingGameAction.sentAt ?? this.pendingGameAction.startedAt) });
      this.pendingGameAction.sentGeneration = null;
      diagnosticLog.record('WARN', 'game_state_sync_requested', { requestId: this.pendingGameAction.requestId, source: 'action_timeout' });
      this.setErrorKey('online.action.waitSync');
      this.requestGameState('action_timeout');
    }, 15_000);
  }

  private armPendingGameStateConfirmation(pending: PendingGameAction, source: string): void {
    this.clearGameActionStateTimer();
    this.gameActionStateTimer = window.setTimeout(() => {
      this.gameActionStateTimer = null;
      if (this.pendingGameAction !== pending || !pending.resultReceived) return;
      if (pending.resultGameRevision !== null && this.gameRevisions.latest >= pending.resultGameRevision) {
        this.pendingGameAction = null;
        this.clearPendingGameActionTimer();
        diagnosticLog.record('INFO', 'operation_wait_released', { actionType: pending.payload.type, requestId: pending.requestId, gameRevision: pending.resultGameRevision });
        this.setError();
        this.renderControls();
        return;
      }
      this.requestGameState(source);
    }, GAME_STATE_CONFIRMATION_GRACE_MS);
  }

  private requestGameState(source: string): void {
    this.cancelGameConnectionProbe();
    if (this.gameStateSyncPending) {
      diagnosticLog.record('INFO', 'game_state_sync_already_pending', { source });
      return;
    }
    const socket = this.socket;
    const generation = this.connectGeneration;
    const pending = this.pendingGameAction;
    if (pending && pending.syncAttempts >= 2) {
      diagnosticLog.record('WARN', 'game_state_sync_failed', { requestId: pending.requestId, source, errorCode: 'retry_exhausted' });
      this.setErrorKey('online.action.checkManual');
      this.reconnectButton.hidden = false;
      return;
    }
    this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.game.waitResult' });
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.game.syncFailed' });
      this.setConnectionKey('online.connection.game_unavailable');
      this.closeSocket();
      this.scheduleReconnect();
      return;
    }
    if (pending) pending.syncAttempts++;
    this.gameStateSyncPending = true;
    this.clearGameStateSyncTimer();
    this.gameStateSyncTimer = window.setTimeout(() => {
      this.gameStateSyncTimer = null;
      if (!this.isCurrentSocket(socket, generation) || !this.gameStateSyncPending) return;
      this.gameStateSyncPending = false;
      diagnosticLog.record('ERROR', 'game_state_sync_timeout', { source, durationMs: 8_000 });
      this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.game.refreshFailed' });
      this.setConnectionKey('online.connection.game_refresh_unavailable');
      this.closeSocket();
      this.renderControls();
      this.scheduleReconnect();
    }, 8_000);
    diagnosticLog.record('INFO', 'game_state_sync_requested', { source });
    try { socket.send(JSON.stringify({ type: 'request-game-state' })); }
    catch {
      this.gameStateSyncPending = false;
      this.clearGameStateSyncTimer();
      this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.game.syncFailed' });
      this.setConnectionKey('online.connection.game_unavailable');
      this.closeSocket();
      this.scheduleReconnect();
    }
  }

  private reconnectAfterStaleGameState(): void {
    this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.game.staleState' });
    this.setConnectionKey('online.connection.stale_game');
    this.closeSocket();
    this.renderControls();
    this.scheduleReconnect();
  }

  private receiveActionResult(result: SocketActionResult): void {
    if (!this.pendingAction || result.requestId !== this.pendingAction.requestId || typeof result.ok !== 'boolean') return;
    const completed = this.pendingAction;
    diagnosticLog.record(result.ok ? 'INFO' : 'WARN', result.ok ? 'room_action_completed' : 'room_action_rejected', { actionType: completed.payload.type, requestId: completed.requestId, revision: result.revision, errorCode: result.code, result: result.ok ? 'accepted' : 'rejected', durationMs: Date.now() - (completed.sentAt ?? completed.startedAt) });
    this.pendingAction = null;
    this.clearPendingActionTimer();
    this.renderControls();
    if (!result.ok) {
      this.setErrorKey(socketErrorMessages[result.code ?? ''] ?? 'online.action.applyFailed');
      if (result.code === 'revision_conflict') { diagnosticLog.record('WARN', 'room_state_sync_requested', { requestId: completed.requestId, source: 'revision_conflict' }); this.stateSyncPending = true; this.socket?.send(JSON.stringify({ type: 'request-state' })); }
      else this.resumeGameConnectionProbe();
      return;
    }
    this.setError();
    if (completed.payload.type === 'leave-room') {
      this.showExitNotice(t('online.room.left'));
      this.finishSessionKey('online.room.left');
    } else if (completed.payload.type === 'close-room') {
      this.finishSessionKey('online.room.closeDone');
    }
    this.resumeGameConnectionProbe();
  }

  private receiveGameActionResult(message: Record<string, unknown>): void {
    if (!this.pendingGameAction || message.requestId !== this.pendingGameAction.requestId || typeof message.ok !== 'boolean') return;
    const completed = this.pendingGameAction;
    diagnosticLog.record(message.ok === false ? 'WARN' : 'INFO', message.ok === false ? 'game_action_rejected' : 'game_action_completed', { actionType: completed.payload.type, requestId: completed.requestId, gameRevision: Number.isSafeInteger(message.gameRevision) ? message.gameRevision as number : undefined, errorCode: typeof message.code === 'string' ? message.code : undefined, result: message.ok === false ? 'rejected' : 'accepted', durationMs: Date.now() - (completed.sentAt ?? completed.startedAt) });
    const resultGameRevision = Number.isSafeInteger(message.gameRevision) ? message.gameRevision as number : null;
    if (message.ok === true && (resultGameRevision === null || resultGameRevision > this.gameRevisions.latest)) {
      completed.resultReceived = true;
      completed.resultGameRevision = resultGameRevision;
      this.clearPendingGameActionTimer();
      this.onGameMessage(message);
      const source = resultGameRevision === null ? 'action_result_revision_missing' : 'action_result_before_state';
      this.setErrorKey(resultGameRevision === null ? 'online.action.confirmedSync' : 'online.action.receivedSync');
      this.armPendingGameStateConfirmation(completed, source);
      this.renderControls();
      return;
    }
    diagnosticLog.record('INFO', 'operation_wait_released', { actionType: completed.payload.type, requestId: completed.requestId, gameRevision: resultGameRevision ?? undefined });
    this.pendingGameAction = null;
    this.clearGameActionStateTimer();
    this.clearPendingGameActionTimer();
    this.onGameMessage(message);
    this.renderControls();
    if (!message.ok) {
      const code = typeof message.code === 'string' ? message.code : '';
      this.setErrorKey(socketErrorMessages[code] ?? 'online.action.gameApplyFailed');
      if (code === 'stale_revision' || code === 'stale_decision') {
        diagnosticLog.record('WARN', 'game_state_sync_requested', { requestId: completed.requestId, source: code });
        this.requestGameState(code);
      }
      else this.resumeGameConnectionProbe();
      return;
    }
    this.setError();
    this.resumeGameConnectionProbe();
  }

  private receiveSocketError(error: SocketError): void {
    const code = error.code ?? 'invalid_message';
    if (this.gameConnectionProbePending && !this.gameStateSyncPending && !error.requestId) {
      this.cancelGameConnectionProbe();
      diagnosticLog.record('WARN', 'game_connection_probe_rejected', { source: 'periodic_probe', errorCode: code, retryAfterMs: error.retryAfterMs });
      this.resumeGameConnectionProbe();
      return;
    }
    if (code === 'rate_limited' && this.gameStateSyncPending && !error.requestId) {
      this.clearGameStateSyncTimer();
      this.gameStateSyncPending = false;
      diagnosticLog.record('WARN', 'game_state_sync_failed', { source: 'server_rate_limit', errorCode: code, retryAfterMs: error.retryAfterMs });
      this.onGameMessage({ type: 'game-connection-state', ready: false, messageKey: 'online.action.rateWait' });
      this.setErrorKey('online.action.rateReconnect');
      this.closeSocket();
      this.scheduleReconnect(error.retryAfterMs);
      diagnosticLog.record('WARN', 'server_rejected_operation', { errorCode: code, retryAfterMs: error.retryAfterMs });
      return;
    }
    const legacyRateLimitRejectedRoomAction = code === 'rate_limited' && !error.requestId &&
      !this.stateSyncPending && this.pendingAction !== null;
    if ((error.requestId && this.pendingAction?.requestId === error.requestId) || legacyRateLimitRejectedRoomAction) {
      if (this.pendingAction) diagnosticLog.record('WARN', 'operation_wait_released', { actionType: this.pendingAction.payload.type, requestId: this.pendingAction.requestId, errorCode: code, result: 'rejected' });
      this.pendingAction = null;
      this.clearPendingActionTimer();
      this.renderControls();
    }
    const legacyRateLimitRejectedGameAction = code === 'rate_limited' && !error.requestId &&
      !this.gameStateSyncPending && this.pendingGameAction !== null;
    const pendingGameAction = this.pendingGameAction;
    if (pendingGameAction && ((error.requestId && pendingGameAction.requestId === error.requestId) || legacyRateLimitRejectedGameAction)) {
      const pending = pendingGameAction;
      diagnosticLog.record('WARN', 'operation_wait_released', { actionType: pending.payload.type, requestId: pending.requestId, errorCode: code, result: 'rejected' });
      this.pendingGameAction = null;
      this.clearGameActionStateTimer();
      this.clearPendingGameActionTimer();
      if (code === 'rate_limited') this.gameActionRetryAt = Date.now() + Math.max(1_000, error.retryAfterMs ?? 1_000);
      this.onGameMessage({ type: 'game-action-result', requestId: pending.requestId, ok: false, code,
        gameRevision: this.state?.gameRevision ?? pending.expectedGameRevision });
      this.renderControls();
    }
    if (code === 'rate_limited') this.setErrorRendered(() => this.rateLimitMessage(error.retryAfterMs));
    else this.setErrorKey(socketErrorMessages[code] ?? 'online.action.rejected');
    if (code === 'unauthorized' || code === 'room_closed') {
      this.finishSessionKey(socketErrorMessages[code] ?? 'online.action.rejected');
    }
    diagnosticLog.record('WARN', 'server_rejected_operation', { errorCode: code, requestId: error.requestId, retryAfterMs: error.retryAfterMs });
  }

  private rateLimitMessage(retryAfterMs?: number): string {
    const remainingMs = retryAfterMs ?? (this.gameActionRetryAt > Date.now() ? this.gameActionRetryAt - Date.now() : undefined);
    return typeof remainingMs === 'number' && Number.isFinite(remainingMs) && remainingMs > 0
      ? t('online.action.rateRetry', { seconds: Math.ceil(remainingMs / 1_000) })
      : socketErrorMessage('rate_limited', 'online.action.rejected');
  }

  private async copyRoomCode(): Promise<void> {
    if (!this.session) return;
    try {
      await navigator.clipboard.writeText(this.session.roomCode);
      this.setStatusKey('online.room.codeCopied');
    } catch {
      this.setErrorKey('online.room.copyFailed');
    }
  }

  private leaveRoom(): void {
    const impact = this.gameActive ? t('online.room.leaveImpact') : '';
    if (!this.session || !window.confirm(t('online.room.leaveConfirm', { impact }))) return;
    this.sendAction({ type: 'leave-room' });
  }

  private finishSession(message: string, preserveGame = false): void {
    this.stopAutomaticConnection();
    if (this.dialog.open) this.dialog.close();
    this.session = null;
    this.syncRoomMenu();
    this.state = null;
    this.gameRevisions.clear();
    this.gameActionRetryAt = 0;
    this.pendingAction = null;
    this.pendingGameAction = null;
    this.gameActive = false;
    this.gameTerminated = false;
    this.clearPendingActionTimer();
    this.clearPendingGameActionTimer();
    this.clearGameActionStateTimer();
    sessionStorage.removeItem(SESSION_KEY);
    this.roomPanel.hidden = true;
    this.setError();
    this.setStatus(message);
    this.renderControls();
    this.updateFormAvailability();
    if (!preserveGame) this.onGameMessage({ type: 'online-session-ended' });
  }

  private finishSessionKey(key: NoArgMessageKey, preserveGame = false): void {
    this.finishSession(t(key), preserveGame);
    this.statusMessage = () => t(key);
  }

  private showExitNotice(message: string): void {
    this.clearExitNotice();
    this.exitNotice.textContent = message;
    this.exitNotice.hidden = false;
    this.exitNoticeTimer = window.setTimeout(() => {
      this.exitNotice.hidden = true;
      this.exitNotice.textContent = '';
      this.exitNoticeTimer = null;
    }, 8000);
  }

  private clearExitNotice(): void {
    if (this.exitNoticeTimer !== null) window.clearTimeout(this.exitNoticeTimer);
    this.exitNoticeTimer = null;
    this.exitNotice.hidden = true;
    this.exitNotice.textContent = '';
  }

  private closeDialog(): void {
    if (this.gameActive) {
      this.dialogWasClosedByUser = false;
      this.dialog.close();
      this.restoreMenuFocus();
      return;
    }
    this.dialogWasClosedByUser = true;
    this.stopAutomaticConnection();
    this.dialog.close();
    this.restoreMenuFocus();
  }

  private restoreMenuFocus(): void {
    document.querySelector<HTMLButtonElement>('#main-menu-toggle')?.focus({ preventScroll: true });
  }

  private restoreMenuFocusIfNoDialogIsOpen(): void {
    if (!this.dialog.open && !this.createDialog.open && !this.joinDialog.open) this.restoreMenuFocus();
  }

  private stopAutomaticConnection(): void {
    this.automaticReconnectAllowed = false;
    this.clearReconnectTimer();
    this.clearStableConnectionTimer();
    this.clearStateSyncTimer();
    this.clearGameStateSyncTimer();
    this.cancelGameConnectionProbe();
    this.clearGameActionStateTimer();
    this.gameStateSyncPending = false;
    this.clearPendingActionTimer();
    this.clearPendingGameActionTimer();
    this.connectGeneration++;
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'Waiting dialog closed');
    this.reconnectButton.hidden = true;
    this.setConnectionKey('online.connection.room_closed_view');
  }

  private closeSocket(invalidate = true): void {
    if (invalidate) this.connectGeneration++;
    this.clearStableConnectionTimer();
    this.clearStateSyncTimer();
    this.clearGameStateSyncTimer();
    this.cancelGameConnectionProbe();
    this.clearGameActionStateTimer();
    this.gameStateSyncPending = false;
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'Connection replaced');
  }

  private isSocketOpen(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  private scheduleGameConnectionProbe(): void {
    this.clearGameConnectionProbeTimer();
    if (!this.gameActive || this.gameTerminated || document.visibilityState === 'hidden' ||
        !this.session || !this.isSocketOpen() || !navigator.onLine || this.gameConnectionProbePending ||
        this.pendingAction || this.pendingGameAction || this.stateSyncPending || this.gameStateSyncPending) return;
    const socket = this.socket;
    const generation = this.connectGeneration;
    this.gameConnectionProbeTimer = window.setTimeout(() => {
      this.gameConnectionProbeTimer = null;
      if (!this.isCurrentSocket(socket!, generation) || !this.gameActive || this.gameTerminated ||
          document.visibilityState === 'hidden' || this.pendingAction || this.pendingGameAction ||
          this.stateSyncPending || this.gameStateSyncPending) {
        this.scheduleGameConnectionProbe();
        return;
      }
      this.gameConnectionProbePending = true;
      diagnosticLog.record('INFO', 'game_connection_probe_sent', { source: 'periodic_probe' });
      try {
        socket!.send(JSON.stringify({ type: 'request-game-state' }));
      } catch {
        this.gameConnectionProbePending = false;
        this.closeSocket();
        this.renderControls();
        this.scheduleReconnect();
        return;
      }
      this.gameConnectionProbeTimer = window.setTimeout(() => {
        this.gameConnectionProbeTimer = null;
        if (!this.gameConnectionProbePending || !this.isCurrentSocket(socket!, generation)) return;
        this.gameConnectionProbePending = false;
        diagnosticLog.record('ERROR', 'game_connection_probe_timeout', {
          source: 'periodic_probe', durationMs: GAME_CONNECTION_PROBE_TIMEOUT_MS,
        });
        this.closeSocket();
        this.renderControls();
        this.scheduleReconnect();
      }, GAME_CONNECTION_PROBE_TIMEOUT_MS);
    }, GAME_CONNECTION_PROBE_INTERVAL_MS);
  }

  private clearGameConnectionProbeTimer(): void {
    if (this.gameConnectionProbeTimer !== null) window.clearTimeout(this.gameConnectionProbeTimer);
    this.gameConnectionProbeTimer = null;
  }

  private cancelGameConnectionProbe(): void {
    this.cancelGameConnectionProbeForReason(false);
  }

  private cancelGameConnectionProbeForReason(ignoreLateResponse: boolean): void {
    this.clearGameConnectionProbeTimer();
    if (ignoreLateResponse && this.gameConnectionProbePending) this.ignoreCancelledGameConnectionProbeResponse = true;
    else if (!ignoreLateResponse) this.ignoreCancelledGameConnectionProbeResponse = false;
    this.gameConnectionProbePending = false;
  }

  private resumeGameConnectionProbe(): void {
    this.scheduleGameConnectionProbe();
  }

  private scheduleReconnect(retryAfterMs?: number): void {
    if (!this.automaticReconnectAllowed || !this.session || this.reconnectTimer !== null) return;
    if (this.session.expiresAt <= Date.now()) {
      this.finishSessionKey('online.room.expired');
      return;
    }
    this.reconnectButton.hidden = false;
    this.renderControls();
    if (document.visibilityState === 'hidden' || !navigator.onLine) return;
    const base = typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs > 0
      ? Math.max(1_000, retryAfterMs)
      : Math.min(30_000, 1_000 * (2 ** this.reconnectAttempt++));
    const delay = typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs > 0
      ? base : Math.round(base * (0.8 + Math.random() * 0.4));
    diagnosticLog.record('WARN', 'reconnect_scheduled', { attempt: this.reconnectAttempt, durationMs: delay });
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }

  private resumeConnection(): void {
    if (document.visibilityState === 'hidden' || !this.session || !this.automaticReconnectAllowed || this.connectionPromise) return;
    if (this.isSocketOpen()) {
      if (this.stateSyncTimer !== null) return;
      const socket = this.socket!;
      const generation = this.connectGeneration;
      try {
        this.setConnectionKey('online.connection.resume_check');
        diagnosticLog.record('INFO', 'room_state_sync_requested', { source: 'page_resume' });
        this.stateSyncPending = true;
        socket.send(JSON.stringify({ type: 'request-state' }));
      } catch {
        this.closeSocket();
        this.renderControls();
        this.scheduleReconnect();
        return;
      }
      this.stateSyncTimer = window.setTimeout(() => {
        this.stateSyncTimer = null;
        if (!this.isCurrentSocket(socket, generation)) return;
        diagnosticLog.record('ERROR', 'state_sync_timeout', { source: 'page_resume', durationMs: 8000 });
        this.setConnectionKey('online.connection.resume_reconnect');
        this.closeSocket();
        this.renderControls();
        this.scheduleReconnect();
      }, 8_000);
      return;
    }
    this.clearReconnectTimer();
    void this.connect();
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private clearStableConnectionTimer(): void {
    if (this.stableConnectionTimer !== null) window.clearTimeout(this.stableConnectionTimer);
    this.stableConnectionTimer = null;
  }

  private clearStateSyncTimer(): void {
    if (this.stateSyncTimer !== null) window.clearTimeout(this.stateSyncTimer);
    this.stateSyncTimer = null;
  }

  private clearGameStateSyncTimer(): void {
    if (this.gameStateSyncTimer !== null) window.clearTimeout(this.gameStateSyncTimer);
    this.gameStateSyncTimer = null;
  }

  private clearGameActionStateTimer(): void {
    if (this.gameActionStateTimer !== null) window.clearTimeout(this.gameActionStateTimer);
    this.gameActionStateTimer = null;
  }

  private clearPendingActionTimer(): void {
    if (this.pendingActionTimer !== null) window.clearTimeout(this.pendingActionTimer);
    this.pendingActionTimer = null;
  }

  private clearPendingGameActionTimer(): void {
    if (this.pendingGameActionTimer !== null) window.clearTimeout(this.pendingGameActionTimer);
    this.pendingGameActionTimer = null;
  }
}
