import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import * as XLSX from "xlsx";
import { api, setToken, getToken, ApiError, isImpersonating, beginImpersonation, endImpersonation, clearAllTokens } from "./api";
import { useApiStore } from "./store";
import {
  LayoutDashboard, Users, Handshake, FileText, UserCheck, ShoppingCart,
  Receipt, ClipboardList, Bell, Coins, UserCog, ListChecks, Building2,
  Plus, X, Check, ChevronRight, ChevronDown, AlertTriangle, CircleDollarSign, RefreshCw,
  UserPlus, ShieldCheck, Ban, Clock, ArrowRight, Search, Mail, Phone,
  BadgeCheck, CalendarClock, Briefcase, Copy, Files, Link2, Pencil, Trash2, Repeat, BarChart3, Download, MoreHorizontal, ChevronsLeft, ChevronsRight, Camera, Star,
  Database, Upload, MessageCircle, ArchiveX, Settings as SettingsIcon,
  Sun, Moon, BookOpen, Award, Landmark, Presentation, ExternalLink, KeyRound, BellOff, Maximize2, Eye, Sparkles, Fingerprint, ChevronLeft, SlidersHorizontal,
  ClipboardCheck, UserSearch
} from "lucide-react";
import { money, fmtDate, fmtDateDMY, Stamp, statusTone, Rail, DonutChart, LineChart, BarChart, SalesPersonBars, ProgressRing, progressColor, Modal, Empty, ConfirmModal, RowActions, exportCSV, usePagination, PaginationBar, TableScrollHint, useConfirm, ADMIN_LIKE, ROLE_LABEL, isSalesRole, isAssignable } from "./ui.jsx";
import { todayStr as salesTaskToday, firstOfWeekStr, firstOfMonthStr, userTaskSnapshot, dailyCompletionColor } from "./salesTasksHelpers";
import { CONTENT_STAGES, contentStageSnapshot } from "./contentStagesHelpers";
import { isMobileOrTablet, isBiometricAvailable, isFaceLockEnabled, enableFaceLock, disableFaceLock, verifyFaceLock, dismissFaceLockPrompt, faceLockPromptDismissed } from "./faceLock";
import { TasksPage } from "./pages/tasks.jsx";
import { AttendanceSignButton, AttendancePage } from "./pages/attendance.jsx";
import { LeadAssignmentManagerPage } from "./pages/leadAssignment.jsx";
import { OnboardingFormTab, PublicOnboardingPage } from "./pages/onboardingForm.jsx";
import { EmailCampaignsTab, BulkEmailTemplateCard } from "./pages/emailCampaigns.jsx";
import { EmployeeOnboardingTab, EmployeeOnboardingListPage, PublicEmployeeOnboardingPage, EmployeeOnboardingSummary } from "./pages/employeeOnboarding.jsx";

/* ---------------------------------------------------------------------- */
/* DESIGN TOKENS                                                          */
/* ---------------------------------------------------------------------- */

// Exported so the public (unauthenticated) Onboarding Form page — which renders standalone,
// outside this whole component tree, see the publicOnboardingToken check below — can pull in the
// exact same design system instead of looking like raw unstyled HTML.
export const CSS = `
  .agw { --ink:#151A1F; --ink-soft:#4B535B; --hair:#E1E6E8; --hair-strong:#C3CBCF;
    --page:#F5F6F6; --surface:#FFFFFF;
    --sidebar:#0E3350; --sidebar-line:#1C4C6E; --sidebar-text:#B9D2E0; --sidebar-text-dim:#6E90A5;
    --brand:#0F99B3; --brand-dark:#0B7E93; --brand-tint:#E1F2F5;
    --gold:#E8791E; --gold-dark:#C05F0F; --gold-tint:#FCEBDA;
    --success:#2B6B4F; --success-tint:#E6F1EA;
    --warning:#95661C; --warning-tint:#FBEEDA;
    --danger:#9E3B33; --danger-tint:#FBE9E6;
    --info:#0E3350; --info-tint:#E6ECF0;
    /* Curvature/elevation scale — "fresh, curved" refresh. radius-sm is for controls (buttons,
       inputs, nav items); radius for cards/panels; radius-lg for modals, which get the most
       noticeably rounder treatment since they're the app's biggest, most frequent surfaces.
       shadow-sm/md are deliberately soft (low opacity, large blur, no hard edge) rather than a
       heavy drop shadow — depth without looking dated. Both no-ops in dark mode (see below),
       where a black shadow on an already-dark surface reads as mud, not depth. */
    --radius-sm: 10px;
    --radius: 16px;
    --radius-lg: 22px;
    --shadow-sm: 0 1px 2px rgba(16,24,32,.05), 0 6px 16px rgba(16,24,32,.05);
    --shadow-md: 0 12px 32px rgba(16,24,32,.12), 0 2px 8px rgba(16,24,32,.06);
    font-family: 'Inter', -apple-system, sans-serif;
    color: var(--ink);
    background: var(--page);
    -webkit-font-smoothing: antialiased;
    /* This app is light-themed only. Without this, Safari/WebKit renders native form
       controls (select, checkbox, date picker, ...) using the OS's Dark Mode palette by
       default — on a Mac in Dark Mode that can make a <select>'s text render in a color
       barely distinguishable from its background, looking exactly like "the dropdown
       doesn't work" even though it's functioning. */
    color-scheme: light;
  }
  .agw .disp { font-family: 'Space Grotesk', 'Inter', sans-serif; }
  .agw .mono { font-family: 'IBM Plex Mono', monospace; }
  .agw * { box-sizing: border-box; }
  .agw button { font-family: inherit; cursor: pointer; }
  .agw input, .agw select, .agw textarea { font-family: inherit; }
  .agw ::-webkit-scrollbar { width: 8px; height: 8px; }
  .agw ::-webkit-scrollbar-thumb { background: #D8D6CD; border-radius: 8px; }

  .agw-shell { display: flex; height: 100%; min-height: 720px; }

  .agw-sidebar { width: 232px; flex-shrink: 0; background: var(--sidebar);
    color: var(--sidebar-text); display: flex; flex-direction: column; transition: width .16s ease; position: relative; }
  .agw-brand { padding: 20px 18px 16px; border-bottom: 1px solid var(--sidebar-line); display: flex; flex-direction: column; align-items: center; text-align: center; }
  .agw-brand-sub { font-size: 10.5px; color: var(--sidebar-text-dim); margin-top: 8px; letter-spacing: .03em;}

  .agw-nav { flex: 1; overflow-y: auto; padding: 10px 10px; }
  .agw-nav-group { font-size: 10.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--sidebar-text-dim);
    padding: 14px 10px 6px; }
  .agw-nav-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-sm);
    font-size: 13.5px; color: var(--sidebar-text); border: none; background: transparent; width: 100%; text-align: left; }
  .agw-nav-item:hover { background: #1B2229; color: #EDEBE4; }
  .agw-nav-item.active { background: var(--brand); color: #fff; }
  .agw-nav-item svg { flex-shrink: 0; }
  .agw-nav-badge { margin-left: auto; background: var(--gold); color: #1B140A; font-size: 10.5px; font-weight: 600;
    padding: 1px 6px; border-radius: 20px; }

  .agw-userbox { border-top: 1px solid var(--sidebar-line); padding: 12px; }
  .agw-userbox select { width: 100%; background: #1B2229; color: #EDEBE4; border: 1px solid var(--sidebar-line);
    border-radius: 8px; padding: 8px; font-size: 12.5px; }
  .agw-userbox label { font-size: 10.5px; color: var(--sidebar-text-dim); text-transform: uppercase; letter-spacing: .06em; display:block; margin-bottom:6px;}

  .agw-collapse-btn { position: absolute; top: 18px; right: -12px; width: 24px; height: 24px; border-radius: 50%;
    background: var(--sidebar); border: 1px solid var(--sidebar-line); color: var(--sidebar-text);
    display: flex; align-items: center; justify-content: center; z-index: 5; }
  .agw-collapse-btn:hover { color: #fff; border-color: var(--brand); }

  .agw-sidebar.collapsed { width: 68px; }
  .agw-sidebar.collapsed .agw-brand-sub,
  .agw-sidebar.collapsed .agw-brand-wordmark,
  .agw-sidebar.collapsed .agw-nav-group,
  .agw-sidebar.collapsed .agw-nav-label,
  .agw-sidebar.collapsed .agw-nav-badge,
  .agw-sidebar.collapsed .agw-userbox label,
  .agw-sidebar.collapsed .agw-userbox select { display: none; }
  .agw-sidebar.collapsed .agw-brand { display: flex; justify-content: center; padding: 20px 0 16px; }
  .agw-sidebar.collapsed .agw-nav-item { justify-content: center; padding: 10px 0; gap: 0; }
  .agw-sidebar.collapsed .agw-userbox { display: flex; justify-content: center; padding: 12px 0; }

  .agw-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
  .agw-topbar { height: 60px; flex-shrink: 0; border-bottom: 1px solid var(--gold-dark); display: flex;
    align-items: center; justify-content: space-between; padding: 0 24px; background: var(--gold);
    --topbar-ink: #fff; --topbar-ink-dim: rgba(255,255,255,.82); --topbar-divider: rgba(255,255,255,.35); --topbar-avatar-bg: rgba(255,255,255,.25); }
  .agw-topbar h1 { font-family: 'Space Grotesk', sans-serif; font-size: 18px; font-weight: 500; margin: 0; color: var(--topbar-ink); }
  .agw-topbar-sub { font-size: 12.5px; color: var(--topbar-ink-dim); margin-top: 1px; }
  .agw-content { flex: 1; overflow-y: auto; padding: 24px; }

  /* Bottom tab bar — hidden on desktop, shown below the responsive breakpoint */
  .agw-bottom-nav { display: none; }
  .agw-more-sheet { display: none; }

  @media (max-width: 860px) {
    .agw-sidebar { display: none; }
    .agw-shell { flex-direction: column; }
    .agw-content { padding: 14px; padding-bottom: 84px; }
    .agw-topbar { padding: 0 14px; }
    .agw-topbar-sub { display: none; }
    .agw-profile-name { display: none; }
    .agw-grid { grid-template-columns: 1fr !important; }
    .board { grid-template-columns: 1fr !important; }
    .row2, .row3 { grid-template-columns: 1fr !important; }
    .agw-table { min-width: 560px; }
    .modal-backdrop { padding: 14px 10px; align-items: center; }
    .modal { max-height: calc(100vh - 28px); }
    .modal-head { padding: 16px 14px 12px; }
    .modal-body { padding: 0 14px 18px; }
    .doc-paper { padding: 18px 16px; }

    .agw-bottom-nav { display: flex; position: fixed; left: 0; right: 0; bottom: 0; height: 62px;
      background: var(--sidebar); border-top: 1px solid var(--sidebar-line); z-index: 40;
      padding-bottom: env(safe-area-inset-bottom, 0); }
    .agw-bottom-item { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 3px; background: none; border: none; color: var(--sidebar-text-dim); font-size: 10px; padding: 6px 2px; position: relative; }
    .agw-bottom-item.active { color: #fff; }
    .agw-bottom-item.active::before { content:''; position: absolute; top: 2px; width: 26px; height: 3px; border-radius: 3px; background: var(--brand); }
    .agw-bottom-item .dot { position: absolute; top: 3px; right: 26%; width: 7px; height: 7px; border-radius: 50%; background: var(--gold); border: 1.5px solid var(--sidebar); }

    .agw-more-sheet { display: block; position: fixed; inset: 0; z-index: 45; }
    .agw-more-backdrop { position: absolute; inset: 0; background: rgba(14,51,80,.45); }
    .agw-more-panel { position: absolute; left: 0; right: 0; bottom: 0; max-height: 82vh; overflow-y: auto;
      background: var(--sidebar); border-radius: 18px 18px 0 0; padding: 8px 8px calc(16px + env(safe-area-inset-bottom, 0)); }
    .agw-more-handle { width: 36px; height: 4px; border-radius: 3px; background: var(--sidebar-line); margin: 8px auto 12px; }
  }

  .agw-bell { position: relative; width: 36px; height: 36px; border-radius: 50%; border: 1px solid rgba(255,255,255,.4);
    background: rgba(255,255,255,.14); display: flex; align-items: center; justify-content: center; color: #fff; }
  .agw-bell .dot { position: absolute; top: 6px; right: 7px; width: 8px; height: 8px; border-radius: 50%; background: #fff; border: 1.5px solid var(--gold); }

  /* overflow-x here (not just below 860px) so a table with enough columns scrolls horizontally
     within its card at any window width, instead of bleeding past the card's edge — this is also
     what TableScrollHint (ui.jsx) needs to find as the scrollable ancestor on desktop. */
  .agw-card { background: var(--surface); border: 1px solid var(--hair); border-radius: var(--radius); padding: 16px 18px; overflow-x: auto; box-shadow: var(--shadow-sm); }
  .agw-grid { display: grid; gap: 14px; }

  .kpi-label { font-size: 12px; color: var(--ink-soft); margin-bottom: 6px; }
  .kpi-value { font-family: 'Space Grotesk', sans-serif; font-size: 26px; font-weight: 500; }
  .kpi-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px; }
  .kpi-top .kpi-label { margin-bottom: 0; }
  .kpi-trend { font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 20px; white-space: nowrap; flex-shrink: 0; }
  .kpi-trend.up { background: var(--success-tint); color: var(--success); }
  .kpi-trend.down { background: var(--danger-tint); color: var(--danger); }
  .kpi-foot { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--hair); font-size: 11px; color: var(--ink-soft);
    display: flex; justify-content: space-between; align-items: center; }
  .kpi-foot { font-size: 11.5px; color: var(--ink-soft); margin-top: 4px; }

  /* Every table in the app gets a clean, clearly visible row+column grid — var(--hair-strong) is a
     deliberately darker/higher-contrast line than var(--hair) (used for ordinary card/input
     borders), because a hairline border doubles as a column divider here and needs to actually
     read as one at a glance, not just as a faint seam. */
  .agw-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .agw-table th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .04em;
    color: var(--ink-soft); font-weight: 500; padding: 9px 12px; white-space:nowrap;
    border-bottom: 1px solid var(--hair-strong); border-right: 1px solid var(--hair-strong); }
  .agw-table td { padding: 11px 12px; vertical-align: middle;
    border-bottom: 1px solid var(--hair-strong); border-right: 1px solid var(--hair-strong); }
  .agw-table th:last-child, .agw-table td:last-child { border-right: none; }
  .agw-table tbody tr:hover { background: #FBFAF7; cursor: pointer; }
  .agw-table tbody tr:last-child td { border-bottom: none; }

  /* HR tabs (Team, Attendance, Payroll, Resigned) — on top of the grid above, also get a tinted
     header and zebra striping, so a wide table with mixed-height cells (avatar+name flex cells,
     etc.) always reads as clean rows and columns. Scoped to .hr-page only, not the rest of the
     app's tables. */
  .hr-page .agw-table thead th { background: var(--page); }
  .hr-page .agw-table tbody tr:last-child td { border-bottom: 1px solid var(--hair-strong); }
  .hr-page .agw-table tbody tr:nth-child(even) { background: var(--page); }
  .hr-page .agw-table tbody tr:hover { background: var(--gold-tint); }

  /* Row-card lists (Team, Leads, Deals, Users & Roles, etc.) — one .agw-card per record instead
     of a <table> row, so this gives back the same hover affordance .agw-table rows had. */
  .row-card:hover { background: #FBFAF7; }
  .hr-page .row-card:hover { background: var(--gold-tint); }

  .btn { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 500;
    padding: 8px 14px; border-radius: var(--radius-sm); border: 1px solid var(--hair); background: var(--surface); color: var(--ink); transition: border-color .12s ease, background .12s ease; }
  .btn:hover { border-color: #C9C6BB; }
  .btn-primary { background: var(--brand); border-color: var(--brand); color: #fff; }
  .btn-primary:hover { background: var(--brand-dark); }
  .btn-ghost { border-color: transparent; background: transparent; }
  .btn-ghost:hover { background: #F0EEE7; }
  .btn-sm { padding: 5px 10px; font-size: 12px; }
  .btn:disabled { opacity: .45; cursor: not-allowed; }

  .stamp { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600;
    letter-spacing: .03em; text-transform: uppercase; padding: 4px 10px 4px 8px; border-radius: 20px;
    border: 1.5px solid; white-space: nowrap; }
  .stamp .ring { width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid currentColor;
    display: flex; align-items: center; justify-content: center; flex-shrink:0; }
  .stamp .ring::after { content:''; width:5px; height:5px; border-radius:50%; background: currentColor; }
  .stamp-success { color: var(--success); background: var(--success-tint); border-color: #BFD9CB; }
  .stamp-warning { color: var(--warning); background: var(--warning-tint); border-color: #EAD4A6; }
  .stamp-danger  { color: var(--danger);  background: var(--danger-tint);  border-color: #EFC3BC; }
  .stamp-info    { color: var(--info);    background: var(--info-tint);    border-color: #C3D8E3; }
  .stamp-neutral { color: var(--ink-soft); background: #F0EEE7; border-color: var(--hair); }
  .stamp-gold    { color: var(--gold); background: var(--gold-tint); border-color: #F2C089; }

  .pill { font-size: 11px; padding: 3px 9px; border-radius: 20px; background: #F0EEE7; color: var(--ink-soft); }

  .rail { display: flex; align-items: center; gap: 0; margin: 4px 0 2px; flex-wrap: wrap; }
  .rail-step { display: flex; align-items: center; }
  .rail-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--hair); flex-shrink:0; }
  .rail-dot.done { background: var(--success); }
  .rail-dot.now { background: var(--brand); box-shadow: 0 0 0 3px var(--brand-tint); }
  .rail-label { font-size: 11px; margin: 0 8px; color: var(--ink-soft); white-space:nowrap; }
  .rail-label.done { color: var(--ink); }
  .rail-label.now { color: var(--brand); font-weight: 600; }
  .rail-line { width: 22px; height: 1px; background: var(--hair); }
  .rail-line.done { background: var(--success); }

  .modal-backdrop { position: fixed; inset: 0; background: rgba(20,18,14,.4); display: flex;
    align-items: center; justify-content: center; padding: 40px 20px; z-index: 50; }
  /* The backdrop itself never scrolls — only .modal-body does, bounded by the modal's own
     max-height. Having both the backdrop and the card independently scrollable (as this used to)
     let the whole rounded card drift around inside the backdrop as you scrolled, instead of just
     its content moving within a fixed card — content would visibly slide past the rounded corner.
     Splitting the card into a fixed .modal-head and a scrolling .modal-body (rather than letting
     the whole card scroll) also sidesteps a browser quirk where a scrollbar can render past a
     container's own border-radius: the card itself (where the radius lives) never scrolls, so
     there's nothing for a scrollbar to poke out of. */
  .modal { background: var(--surface); border-radius: var(--radius-lg); width: 100%; max-width: 620px; max-height: calc(100vh - 80px); overflow: hidden; box-shadow: var(--shadow-md); display: flex; flex-direction: column; }
  .modal-head { padding: 22px 24px 18px; flex-shrink: 0; }
  .modal-body { padding: 0 24px 24px; overflow-y: auto; min-height: 0; }
  /* Any table sitting directly inside a modal (several PDF/document preview modals render one
     without their own overflow wrapper) scrolls horizontally instead of blowing out the modal's
     width on a narrow screen. */
  .modal div:has(> table) { overflow-x: auto; }
  .doc-paper { border: 1px solid var(--hair); border-radius: var(--radius-sm); padding: 32px 36px; background: #fff; overflow-x: auto;
    font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif; }
  /* IBM Plex Mono's "0" glyph has a dot through it by default (meant to disambiguate 0 from O in
     code) — looks like a stray mark rather than a normal zero in a plain money amount, so amounts
     inside the quotation document use the document's own font instead of the app-wide .mono one. */
  .doc-paper .mono { font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif; }
  /* Visual edit's fields used to be a flat dashed underline flush against the page — looked like a
     stray formatting artifact rather than something you could click into. Soft-UI treatment instead
     of a hard outline: no visible border, a gently rounded card sitting on a soft shadow so it reads
     as "lifted" off the page, still in the app's own gold accent (not a borrowed blue) so it stays
     consistent with the rest of the CRM. */
  .doc-paper input, .doc-paper textarea { border: none; border-radius: var(--radius); background: var(--page);
    padding: 9px 12px; box-shadow: 0 1px 2px rgba(16,24,32,.04), 0 4px 10px rgba(16,24,32,.06);
    transition: box-shadow .15s ease, background .15s ease; }
  .doc-paper input:focus, .doc-paper textarea:focus { outline: none; background: var(--surface);
    box-shadow: 0 0 0 3px var(--gold-tint), 0 2px 8px rgba(16,24,32,.08); }
  .doc-paper input::placeholder, .doc-paper textarea::placeholder { color: var(--ink-soft); opacity: .6; }
  .remove-item-btn { transition: background .12s ease, color .12s ease; }
  .remove-item-btn:hover { background: var(--danger) !important; color: #fff !important; }

  /* Floating "more to see" affordance injected by TableScrollHint (ui.jsx) over any wide table
     that's actually overflowing on a small screen — pulses so it's not just another static icon
     lost in the corner. Positioned via inline top/left set in JS, not CSS. Colors are hardcoded
     (not var(--brand)) because the button is appended straight to <body>, outside the .agw root
     that custom property is scoped to. */
  .table-scroll-hint { position: fixed; width: 32px; height: 32px; border-radius: 50%;
    background: #1391AC; color: #fff; border: none; align-items: center; justify-content: center;
    font-size: 17px; line-height: 1; box-shadow: 0 2px 10px rgba(0,0,0,.28); z-index: 60;
    animation: table-scroll-hint-pulse 1.8s ease-in-out infinite; }
  .table-scroll-hint:active { transform: scale(0.92); }
  @keyframes table-scroll-hint-pulse {
    0%, 100% { box-shadow: 0 2px 10px rgba(0,0,0,.28); }
    50% { box-shadow: 0 2px 14px 3px rgba(19,145,172,.6); }
  }
  .modal h3 { font-family:'Space Grotesk', sans-serif; font-size: 16.5px; margin: 0 0 4px; font-weight: 500; }
  .modal-sub { font-size: 12.5px; color: var(--ink-soft); margin-bottom: 18px; }
  /* .modal-head already carries its own bottom padding for this gap — avoids doubling it up. */
  .modal-head .modal-sub { margin-bottom: 0; }
  .field { margin-bottom: 12px; }
  .field label { display: block; font-size: 12px; color: var(--ink-soft); margin-bottom: 5px; }
  .field input, .field select, .field textarea { width: 100%; border: 1px solid var(--hair); border-radius: var(--radius-sm);
    padding: 8px 10px; font-size: 13.5px; background: var(--surface); color: var(--ink); appearance: auto; -webkit-appearance: auto; }
  .field input:focus, .field select:focus, .field textarea:focus { outline: 2px solid var(--brand-tint); border-color: var(--brand); }
  /* Plain typing for amount fields — no spinner arrows, and the mouse-wheel-over-a-focused-number-
     input browser default (which silently bumps the value while someone's just scrolling the page)
     is disabled globally via a wheel listener that blurs the field; see the App component. */
  input[type=number] { -moz-appearance: textfield; }
  input[type=number]::-webkit-outer-spin-button, input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .row3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }

  .tabbar { display: flex; gap: 4px; border-bottom: 1px solid var(--hair); margin-bottom: 18px; }
  .tab { padding: 9px 14px; font-size: 13px; border: none; background: none; color: var(--ink-soft);
    border-bottom: 2px solid transparent; margin-bottom: -1px; }
  .tab.active { color: var(--brand); border-bottom-color: var(--brand); font-weight: 500; }

  .empty { text-align: center; padding: 48px 20px; color: var(--ink-soft); }
  .empty svg { opacity: .35; margin-bottom: 10px; }

  .board { display: grid; grid-template-columns: repeat(5, minmax(200px,1fr)); gap: 12px; overflow-x: auto; }
  .board-col { background: #F0EFE9; border-radius: var(--radius); padding: 10px; min-width: 200px; transition: background .12s ease; }
  .board-col.drag-over { background: var(--brand-tint); outline: 2px dashed var(--brand); outline-offset: -2px; }
  .job-card[draggable="true"] { cursor: grab; }
  .job-card.dragging { opacity: .4; }
  .board-col h4 { font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: var(--ink-soft);
    margin: 4px 6px 10px; display:flex; justify-content:space-between; align-items:center;}
  .job-card { background: var(--surface); border: 1px solid var(--hair); border-radius: var(--radius-sm); padding: 11px 12px; margin-bottom: 9px; box-shadow: var(--shadow-sm); }
  .job-card h5 { font-size: 13px; font-weight: 500; margin: 0 0 4px; }
  .job-card .meta { font-size: 11px; color: var(--ink-soft); margin-bottom: 6px; }
  .avatars { display: flex; gap: -4px; }
  .avatar { width: 22px; height: 22px; border-radius: 50%; background: var(--brand-tint); color: var(--brand);
    font-size: 10px; font-weight: 600; display:flex; align-items:center; justify-content:center;
    border: 1.5px solid #fff; margin-left: -6px; }
  .avatar:first-child { margin-left: 0; }

  .notif-item { display: flex; gap: 10px; padding: 12px 4px; border-bottom: 1px solid var(--hair); }
  .notif-item:last-child { border-bottom: none; }
  .notif-icon { width: 30px; height: 30px; border-radius: 50%; display:flex; align-items:center; justify-content:center; flex-shrink:0;}
  .notif-unread { background: #FBFAF5; }

  .checklist-item { display:flex; align-items:center; gap:9px; padding:7px 0; border-bottom:1px dashed var(--hair); font-size:13px;}
  .checklist-item:last-child{ border-bottom:none;}
  .checkbox { width:18px; height:18px; border-radius:5px; border:1.5px solid var(--hair); display:flex; align-items:center;
    justify-content:center; flex-shrink:0; background:#fff;}
  .checkbox.checked { background: var(--success); border-color: var(--success); color:#fff; }

  .side-note { font-size: 12px; color: var(--ink-soft); background: #F7F6F1; border: 1px dashed var(--hair);
    border-radius: var(--radius-sm); padding: 9px 11px; margin-top: 10px; }

  .no-spinner::-webkit-outer-spin-button, .no-spinner::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .no-spinner { -moz-appearance: textfield; }

  .agw-loader { height: 100%; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    background: radial-gradient(circle at 50% 40%, #123a5c 0%, var(--sidebar) 62%); }
  .agw-loader-mark { position: relative; width: 132px; height: 132px; display: flex; align-items: center; justify-content: center; }
  .agw-loader-ring { position: absolute; inset: 0; border-radius: 50%; border: 3px solid rgba(232,121,30,0.16);
    border-top-color: var(--gold); animation: agw-spin 1s linear infinite; }
  .agw-loader-logo { width: 76px; height: 76px; border-radius: 50%; background: #fff; display: flex; align-items: center;
    justify-content: center; box-shadow: 0 6px 24px rgba(0,0,0,0.28); animation: agw-pulse 1.8s ease-in-out infinite; }
  .agw-loader-logo img { width: 52px; height: auto; display: block; }
  .agw-loader-sub { margin-top: 22px; }
  .agw-loader-sub img { height: 22px; width: auto; display: block; opacity: 0.92; }
  .agw-loader-text { margin-top: 14px; font-size: 12.5px; letter-spacing: .04em; color: var(--sidebar-text-dim); }
  @keyframes agw-spin { to { transform: rotate(360deg); } }
  @keyframes agw-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.045); } }

  /* --- Dark theme --------------------------------------------------------------------------
     Toggled via a class on <html> (not on each .agw root individually — there are three
     independent ones: Login, LoadingScreen, and the main shell) so every screen picks it up.
     Brand/accent hues (--brand, --gold, --sidebar*) stay the same in both themes; only the
     surface/text/border tokens and the pastel "tint" backgrounds flip. Everything that already
     reads var(--ink), var(--surface), etc. — which is nearly the whole app — re-themes for free;
     only a handful of hardcoded literals (not var()) needed their own dark override below. */
  html.dark .agw {
    --ink:#E7EAEE; --ink-soft:#9AA4AE; --hair:#2B333C; --hair-strong:#4A5663;
    --page:#13171C; --surface:#1B2128;
    --brand-tint:#0F2C33; --gold-tint:#3A2712; --success-tint:#12291F; --warning-tint:#332510; --danger-tint:#30201D; --info-tint:#1A2530;
    color-scheme: dark;
  }
  html.dark .agw ::-webkit-scrollbar-thumb { background: #3A424C; }
  html.dark .agw .stamp-success { border-color: #234433; }
  html.dark .agw .stamp-warning { border-color: #4A3A18; }
  html.dark .agw .stamp-danger  { border-color: #4A2F29; }
  html.dark .agw .stamp-info    { border-color: #26384A; }
  html.dark .agw .stamp-gold    { border-color: #4A3417; }
  html.dark .agw .stamp-neutral { background: #262E37; }
  html.dark .agw .pill { background: #262E37; }
  html.dark .agw .agw-table tbody tr:hover { background: #20272F; }
  html.dark .agw .row-card:hover { background: #20272F; }
  html.dark .agw .side-note { background: #20272F; }
  html.dark .agw .checkbox { background: var(--surface); }
  html.dark .agw .board-col { background: #171D24; }
  html.dark .agw .job-card:hover { border-color: var(--brand); }
  html.dark .agw .btn-ghost:hover { background: #262E37; }
  html.dark .agw .notif-unread { background: #1C2731; }
  /* A soft shadow reads as depth against a light page; against an already-dark surface it just
     reads as a murky edge, so dark mode drops back to the border alone for definition. */
  html.dark .agw .agw-card, html.dark .agw .job-card { box-shadow: none; }
  html.dark .agw .modal { box-shadow: 0 12px 32px rgba(0,0,0,.45); }

  /* Popup/modal windows always render in light-mode colors, even with dark mode on for the rest
     of the app — re-declares the same tokens html.dark .agw overrides above, scoped one level
     deeper so it wins, plus the handful of hardcoded (non-var) dark tweaks that would otherwise
     still leak into a modal's stamps/pills/tables/side-notes. The explicit color re-declaration
     matters even though --ink is already reset above: .agw sets color: var(--ink) once, at the
     app root, and that computed (dark-mode) color then inherits into the modal like any other
     inherited property — plain text with no color of its own (a title, a note) never re-reads
     var(--ink) at its own position, so it stayed the old light-on-dark color despite the token
     reset. Re-declaring color here forces that re-read at the modal's own scope. */
  html.dark .agw .modal {
    --ink:#151A1F; --ink-soft:#4B535B; --hair:#E1E6E8; --hair-strong:#C3CBCF;
    --page:#F5F6F6; --surface:#FFFFFF;
    --brand-tint:#E1F2F5; --gold-tint:#FCEBDA; --success-tint:#E6F1EA; --warning-tint:#FBEEDA; --danger-tint:#FBE9E6; --info-tint:#E6ECF0;
    color: var(--ink);
    color-scheme: light;
  }
  html.dark .agw .modal .stamp-success { border-color: #BFD9CB; }
  html.dark .agw .modal .stamp-warning { border-color: #EAD4A6; }
  html.dark .agw .modal .stamp-danger  { border-color: #EFC3BC; }
  html.dark .agw .modal .stamp-info    { border-color: #C3D8E3; }
  html.dark .agw .modal .stamp-gold    { border-color: #F2C089; }
  html.dark .agw .modal .stamp-neutral { background: #F0EEE7; }
  html.dark .agw .modal .pill { background: #F0EEE7; }
  html.dark .agw .modal .agw-table tbody tr:hover { background: #FBFAF7; }
  html.dark .agw .modal .side-note { background: #F7F6F1; }

  .theme-toggle { width: 34px; height: 34px; border-radius: 50%; background: rgba(255,255,255,.18); border: none;
    color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .theme-toggle:hover { background: rgba(255,255,255,.3); }
  .theme-toggle:disabled { opacity: .6; cursor: default; }
  @keyframes agw-spin { to { transform: rotate(360deg); } }
  .agw-spin { animation: agw-spin 0.8s linear infinite; }

  /* Collapsed "What's new" tab — sits closed against the right edge of the viewport until
     clicked, rather than permanently occupying Dashboard space with an always-open card. */
  .whats-new-tab { position: fixed; top: 50%; right: 0; transform: translateY(-50%) rotate(180deg);
    writing-mode: vertical-rl; display: flex; align-items: center; gap: 6px; padding: 10px 7px;
    background: var(--brand); color: #fff; border: none; border-radius: 10px 0 0 10px; cursor: pointer;
    font-size: 12.5px; font-weight: 500; letter-spacing: .02em; box-shadow: var(--shadow-sm); z-index: 40; }
  .whats-new-tab:hover { background: var(--brand-dark); }
  .whats-new-dot { writing-mode: horizontal-tb; width: 7px; height: 7px; border-radius: 50%; background: var(--gold); flex-shrink: 0; }
  .whats-new-panel { position: fixed; top: 0; right: 0; bottom: 0; width: 340px; max-width: calc(100vw - 32px);
    background: var(--surface); box-shadow: var(--shadow-md); z-index: 55; padding: 18px; overflow-y: auto;
    border-left: 1px solid var(--hair); }
  .whats-new-backdrop { position: fixed; inset: 0; background: rgba(20,18,14,.3); z-index: 54; }

  /* A just-approved quotation's row/button draws the eye until it's actually been acted on
     (clicked open, download clicked) — not a permanent style, just an attention pulse. */
  @keyframes quote-approved-blink { 0%, 100% { background: var(--gold-tint); } 50% { background: transparent; } }
  .quote-row-approved { animation: quote-approved-blink 1.3s ease-in-out infinite; cursor: pointer; }
  @keyframes btn-blink-glow { 0%, 100% { box-shadow: 0 0 0 0 rgba(232,121,30,.55); } 50% { box-shadow: 0 0 0 5px rgba(232,121,30,0); } }
  .btn-blink { animation: btn-blink-glow 1.1s ease-in-out infinite; border-color: var(--gold) !important; }
  .quote-id-link { background: none; border: none; padding: 0; font: inherit; color: var(--brand); cursor: pointer; text-decoration: none; }
  .quote-id-link:hover { text-decoration: underline; }

  /* --- "Glass" theme -----------------------------------------------------------------------
     Opt-in via the Sparkles toggle in the topbar — a per-browser preference, not a global app
     theme like light/dark above. Two scopes: .agw-shell.theme-glass restyles the shared
     sidebar/topbar chrome (every page gets this once the toggle is on), while .theme-glass-page
     is added by each page to its own root (every page has it now). The shell itself carries the
     same soft gradient every page's content already paints, so the sidebar/topbar — translucent,
     blurred — have something colorful behind them to actually look like glass, not just tinted.
     Matching the original prototype means more than recoloring: there, the sidebar and topbar are
     floating rounded glass panels inset from the window edges (like any other glass card), not
     flush edge-to-edge bars — so the shell itself gets padding+gap here, and both get border-radius
     instead of a hard edge/border-bottom. The prototype's sidebar/topbar are also light — white
     glass like every card, not a dark/tinted panel — so nav text flips to dark ink here too (via
     the --sidebar-* custom properties already used throughout the sidebar's own CSS and the
     --topbar-* ones just added above), and the brand swaps to the navy Smart CRM logo (see
     Dashboard's sidebar JSX) since the white logo file disappears on a light background. */
  .agw-shell.theme-glass { background: linear-gradient(135deg, #E3F6F8 0%, #EAF3F2 32%, #FBF1E6 68%, #FDEADA 100%); background-attachment: fixed;
    padding: 20px; gap: 20px; box-sizing: border-box; }
  .agw-shell.theme-glass .agw-sidebar { border-radius: 24px; background: rgba(255,255,255,.56); backdrop-filter: blur(24px) saturate(180%); -webkit-backdrop-filter: blur(24px) saturate(180%);
    border: 1px solid rgba(255,255,255,.9); box-shadow: inset 0 1px 0 rgba(255,255,255,.95), 0 10px 36px rgba(14,51,80,.1), 0 1px 2px rgba(14,51,80,.05);
    --sidebar: rgba(255,255,255,.7); --sidebar-line: rgba(14,51,80,.12); --sidebar-text: #3F4A54; --sidebar-text-dim: #8DA0AC; }
  .agw-shell.theme-glass .agw-brand { border-bottom-color: var(--sidebar-line); }
  .agw-shell.theme-glass .agw-nav-item:hover { background: rgba(15,153,179,.1); color: #0E3350; }
  .agw-shell.theme-glass .agw-nav-item.active { background: linear-gradient(135deg,#0F99B3,#0B7E93); border-radius: 14px; box-shadow: 0 6px 16px rgba(15,153,179,.35); }
  .agw-shell.theme-glass .agw-userbox { border-top-color: var(--sidebar-line); }
  .agw-shell.theme-glass .agw-userbox select { background: rgba(255,255,255,.7); color: #0E3350; }
  .agw-shell.theme-glass .agw-topbar { border-radius: 18px; margin-bottom: 20px; border-bottom: none;
    background: rgba(255,255,255,.56); backdrop-filter: blur(24px) saturate(180%); -webkit-backdrop-filter: blur(24px) saturate(180%);
    border: 1px solid rgba(255,255,255,.9); box-shadow: inset 0 1px 0 rgba(255,255,255,.95), 0 10px 30px rgba(14,51,80,.1), 0 1px 2px rgba(14,51,80,.05);
    --topbar-ink: #0E3350; --topbar-ink-dim: #6B7B87; --topbar-divider: rgba(14,51,80,.14); --topbar-avatar-bg: rgba(15,153,179,.15); }
  .agw-shell.theme-glass .agw-topbar .theme-toggle { background: rgba(14,51,80,.06); color: #0E3350; }
  .agw-shell.theme-glass .agw-topbar .theme-toggle.active { background: rgba(15,153,179,.18); }
  .agw-shell.theme-glass .agw-topbar .agw-bell { background: rgba(14,51,80,.06); border-color: rgba(14,51,80,.14); color: #0E3350; }
  @media (max-width: 860px) {
    .agw-shell.theme-glass { padding: 10px; gap: 10px; }
    .agw-shell.theme-glass .agw-topbar { margin-bottom: 10px; }
    /* Same floating-glass treatment as the sidebar/topbar: inset from the screen edges and
       rounded, rather than a flush bar — the active tab gets a filled pill instead of the
       classic thin top indicator line. The class goes directly on <nav> (not .agw-shell), since
       the bottom nav renders as a sibling of .agw-shell, not a descendant of it. */
    .agw-bottom-nav.theme-glass { left: 10px; right: 10px; bottom: 10px; height: 64px; border-radius: 20px;
      background: rgba(255,255,255,.72); backdrop-filter: blur(24px) saturate(180%); -webkit-backdrop-filter: blur(24px) saturate(180%);
      border: 1px solid rgba(255,255,255,.9); box-shadow: inset 0 1px 0 rgba(255,255,255,.95), 0 10px 30px rgba(14,51,80,.14);
      padding-bottom: 0; gap: 4px; padding-left: 6px; padding-right: 6px; }
    .agw-bottom-nav.theme-glass .agw-bottom-item { color: #8DA0AC; margin: 8px 0; border-radius: 14px; }
    .agw-bottom-nav.theme-glass .agw-bottom-item.active { color: #fff; background: linear-gradient(135deg,#0F99B3,#0B7E93); box-shadow: 0 6px 16px rgba(15,153,179,.35); }
    .agw-bottom-nav.theme-glass .agw-bottom-item.active::before { display: none; }
    .agw-bottom-nav.theme-glass .agw-bottom-item .dot { border-color: rgba(255,255,255,.9); }
    .agw-shell.theme-glass .agw-content { padding-bottom: 96px; }

    /* The "More" sheet is the mobile stand-in for the sidebar (hidden below this breakpoint) —
       same light-glass treatment as .agw-sidebar gets on desktop. It renders as a sibling of
       .agw-shell too, so this is scoped off .agw.theme-glass (the outer wrapper) rather than
       .agw-shell.theme-glass, same fix as the bottom nav above. */
    .agw.theme-glass .agw-more-panel { background: rgba(255,255,255,.86); backdrop-filter: blur(24px) saturate(180%); -webkit-backdrop-filter: blur(24px) saturate(180%);
      border-top: 1px solid rgba(255,255,255,.9); box-shadow: 0 -10px 30px rgba(14,51,80,.14);
      --sidebar: rgba(255,255,255,.7); --sidebar-line: rgba(14,51,80,.12); --sidebar-text: #3F4A54; --sidebar-text-dim: #8DA0AC; }
    .agw.theme-glass .agw-more-panel .agw-nav-item:hover { background: rgba(15,153,179,.1); color: #0E3350; }
    .agw.theme-glass .agw-more-panel .agw-nav-item.active { background: linear-gradient(135deg,#0F99B3,#0B7E93); }
    .agw.theme-glass .agw-more-panel .agw-userbox select { background: rgba(255,255,255,.7); color: #0E3350; }
  }

  .agw .theme-glass-page { margin: -24px; padding: 24px; min-height: calc(100% + 48px);
    background: linear-gradient(135deg, #E3F6F8 0%, #EAF3F2 32%, #FBF1E6 68%, #FDEADA 100%); }
  .agw .theme-glass-page .agw-card { background: rgba(255,255,255,.58); backdrop-filter: blur(22px) saturate(180%);
    -webkit-backdrop-filter: blur(22px) saturate(180%); border: 1px solid rgba(255,255,255,.9); border-radius: 20px;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.95), 0 10px 30px rgba(14,51,80,.1), 0 1px 2px rgba(14,51,80,.05); }
  .agw .theme-glass-page .kpi-value { color: #0E3350; }
  .agw .theme-glass-page .kpi-label { color: #6B7B87; }
  .agw .theme-glass-page .btn-primary { background: linear-gradient(135deg,#0F99B3,#0B7E93); border-color: transparent;
    box-shadow: 0 8px 20px rgba(15,153,179,.35); }
  .agw .theme-glass-page .btn-primary:hover { background: linear-gradient(135deg,#0B7E93,#0F99B3); }
  .agw .theme-glass-page .tabbar { border-bottom: none; gap: 6px; }
  .agw .theme-glass-page .tab { border-radius: 12px; border-bottom: none; }
  .agw .theme-glass-page .tab.active { background: linear-gradient(135deg,#0F99B3,#0B7E93); color: #fff; border-bottom: none; }
  .agw .theme-glass-page .avatar { background: linear-gradient(135deg,#0F99B3,#0E3350); color: #fff; }
  .agw .theme-glass-page .btn-ghost:hover { background: rgba(15,153,179,.1); }
  .agw .theme-glass-page .side-note { background: rgba(255,255,255,.5); border: 1px dashed rgba(14,51,80,.15); }
  .agw .theme-glass-page .board-col { background: rgba(255,255,255,.45); backdrop-filter: blur(16px) saturate(160%);
    -webkit-backdrop-filter: blur(16px) saturate(160%); border: 1px solid rgba(255,255,255,.7); border-radius: 16px; }
  .agw .theme-glass-page .job-card { background: rgba(255,255,255,.72); border: 1px solid rgba(255,255,255,.9);
    border-radius: 14px; box-shadow: 0 6px 16px rgba(14,51,80,.08); }
  .agw .theme-glass-page .agw-table thead th { background: rgba(255,255,255,.4); }
  .agw .theme-glass-page .agw-table tbody tr:hover { background: rgba(15,153,179,.08); }
  .agw .theme-glass-page .row-card:hover { background: rgba(15,153,179,.08); }
  .agw .theme-glass-page .pill { background: rgba(15,153,179,.12); color: #0B7E93; }
  @media (max-width: 860px) {
    .agw .theme-glass-page { margin: -14px; padding: 14px; min-height: calc(100% + 28px); }
  }

  /* --- Glass theme, dark mode ---------------------------------------------------------------
     Every glass surface above is a flat white rgba() — fine on its own, but it means toggling
     dark mode while glass is on changed nothing anyone could see (dark mode's own --ink/--page/
     --surface tokens never touch a hardcoded rgba(255,255,255,...)), which read as "the toggle
     doesn't work". Re-themes each one to a dark, translucent equivalent instead, reusing the
     dark-mode --ink/--ink-soft tokens already defined above wherever possible so the two systems
     stay in sync automatically rather than drifting apart again later. */
  html.dark .agw-shell.theme-glass,
  html.dark .agw .theme-glass-page {
    background: linear-gradient(135deg, #0D2429 0%, #13201B 32%, #231B10 68%, #2A1709 100%);
  }
  html.dark .agw-shell.theme-glass .agw-sidebar {
    background: rgba(22,28,34,.62); border-color: rgba(255,255,255,.08);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 10px 36px rgba(0,0,0,.35);
    --sidebar: rgba(255,255,255,.06); --sidebar-line: rgba(255,255,255,.12); --sidebar-text: var(--ink); --sidebar-text-dim: var(--ink-soft); }
  html.dark .agw-shell.theme-glass .agw-nav-item:hover { background: rgba(15,153,179,.18); color: var(--ink); }
  html.dark .agw-shell.theme-glass .agw-userbox select { background: rgba(255,255,255,.08); color: var(--ink); }
  html.dark .agw-shell.theme-glass .agw-topbar {
    background: rgba(22,28,34,.62); border-color: rgba(255,255,255,.08);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 10px 30px rgba(0,0,0,.35);
    --topbar-ink: var(--ink); --topbar-ink-dim: var(--ink-soft); --topbar-divider: rgba(255,255,255,.14); --topbar-avatar-bg: rgba(15,153,179,.22); }
  html.dark .agw-shell.theme-glass .agw-topbar .theme-toggle { background: rgba(255,255,255,.08); color: var(--ink); }
  html.dark .agw-shell.theme-glass .agw-topbar .agw-bell { background: rgba(255,255,255,.08); border-color: rgba(255,255,255,.14); color: var(--ink); }
  html.dark .agw .theme-glass-page .agw-card {
    background: rgba(27,33,40,.65); border-color: rgba(255,255,255,.08);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.05), 0 10px 30px rgba(0,0,0,.3); }
  html.dark .agw .theme-glass-page .kpi-value { color: var(--ink); }
  html.dark .agw .theme-glass-page .kpi-label { color: var(--ink-soft); }
  html.dark .agw .theme-glass-page .btn-ghost:hover { background: rgba(15,153,179,.16); }
  html.dark .agw .theme-glass-page .side-note { background: rgba(255,255,255,.05); border-color: rgba(255,255,255,.15); }
  html.dark .agw .theme-glass-page .board-col { background: rgba(255,255,255,.04); border-color: rgba(255,255,255,.1); }
  html.dark .agw .theme-glass-page .job-card { background: rgba(27,33,40,.78); border-color: rgba(255,255,255,.1); box-shadow: none; }
  html.dark .agw .theme-glass-page .agw-table thead th { background: rgba(255,255,255,.04); }
  html.dark .agw .theme-glass-page .agw-table tbody tr:hover { background: rgba(15,153,179,.12); }
  html.dark .agw .theme-glass-page .row-card:hover { background: rgba(15,153,179,.12); }
  html.dark .agw .theme-glass-page .pill { background: rgba(15,153,179,.2); color: #7FD4E3; }
  @media (max-width: 860px) {
    html.dark .agw-bottom-nav.theme-glass {
      background: rgba(22,28,34,.72); border-color: rgba(255,255,255,.08);
      box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 10px 30px rgba(0,0,0,.35); }
    html.dark .agw-bottom-nav.theme-glass .agw-bottom-item .dot { border-color: rgba(255,255,255,.2); }
    html.dark .agw.theme-glass .agw-more-panel {
      background: rgba(22,28,34,.88); border-color: rgba(255,255,255,.08);
      box-shadow: 0 -10px 30px rgba(0,0,0,.35);
      --sidebar: rgba(255,255,255,.06); --sidebar-line: rgba(255,255,255,.12); --sidebar-text: var(--ink); --sidebar-text-dim: var(--ink-soft); }
    html.dark .agw.theme-glass .agw-more-panel .agw-nav-item:hover { background: rgba(15,153,179,.18); color: var(--ink); }
    html.dark .agw.theme-glass .agw-more-panel .agw-userbox select { background: rgba(255,255,255,.08); color: var(--ink); }
  }
`;

/* ---------------------------------------------------------------------- */
/* SEED DATA                                                              */
/* ---------------------------------------------------------------------- */

const SERVICES = [
  "100% Foreign Ownership Company Formation",
  "Company Formation with Qatari Partner",
  "Growth Partner Program",
  "Bank Account Opening",
  "PRO Services",
  "Office Space Assistance",
];

const FEE_TYPES = ["Professional Fee", "Government Fee"];

// Quotation color themes — mirrors THEMES in src/utils/quotationPdf.js so the on-screen preview
// matches the real generated PDF exactly.
const QUOTE_THEMES = {
  charcoal: { label: "Modern Charcoal", headerBg: "#2A2E33", totalBg: "#F5F6F6", totalText: "#151A1F", heading: "#151A1F" },
  teal:     { label: "Teal Classic",    headerBg: "#0D7288", totalBg: "#E1F2F5", totalText: "#0D7288", heading: "#0D7288" },
  gold:     { label: "Gold Accent",     headerBg: "#C05F0F", totalBg: "#FCEBDA", totalText: "#C05F0F", heading: "#C05F0F" },
};
const QUOTE_THEME_KEYS = Object.keys(QUOTE_THEMES);

const DEFAULT_BANK = "ADDRESS GATEWAY BUSINESS SERVICES\nBank - Commercial Bank, Account Number - 4680-21670035-001\nIBAN - QA14CBQA000000468021670035001, Company Fawran - ER-17274261\nDoha, Qatar";
const DEFAULT_FOOTER_NOTE = "This quotation is provided for estimation purposes only and does not constitute legal or financial advice; signature is not required.";

// ROLE_LABEL and ADMIN_LIKE now live in ui.jsx (imported above) — the single source of truth for
// both, previously duplicated independently here and re-declared in five page-level files.

// Only Accounts/Admin-tier convert an accepted quotation into a Sales Order, onboard a Sales Order
// into an Invoice, and get the clean (non-watermarked, downloadable) Sales Order/Invoice PDF —
// every other role sees those documents watermarked "INTERNAL USE ONLY" and can't download them.
const isAccountsOrAdmin = (role) => ADMIN_LIKE.includes(role) || role === "accounts";
// A quotation sitting in "Client Accepted" is, from the salesperson's own point of view, just
// waiting on Accounts to invoice it — Accounts/Admin still need to see the real "Client Accepted"
// label (that's their cue to convert it), so this only relabels the display for everyone else.
const quotationStatusLabel = (status, role) => (status === "Client Accepted" && !isAccountsOrAdmin(role) ? "Under Payment Process" : status);

// Mirrors src/utils/helpers.js's professionalFeeTotal exactly — only Professional Fee line items
// count toward business volume, pipeline value, and incentive calculations. A line's effective fee
// type is its own `feeType` if tagged, else the quotation's whole-document `feeType` (so a
// pre-single-quotation-model record, whose items were never tagged individually, still resolves
// correctly). Order-level discount is allocated proportionally across the two subtotals.
const professionalFeeAmount = (items, orderDiscount, quotationFeeType, orderDiscountType = "amount") => {
  const list = items || [];
  const lineAmount = (it) => it.qty * it.price * (1 - (it.discountPct || 0) / 100);
  const isGovernmentFee = (it) => (it.feeType || quotationFeeType || "Professional Fee") === "Government Fee";
  const subtotal = list.reduce((a, it) => a + lineAmount(it), 0);
  if (subtotal <= 0) return 0;
  const profSubtotal = list.filter((it) => !isGovernmentFee(it)).reduce((a, it) => a + lineAmount(it), 0);
  const profShare = profSubtotal / subtotal;
  const pct = Math.min(100, Math.max(0, orderDiscount || 0));
  const discountAmount = orderDiscountType === "percent" ? subtotal * (pct / 100) : (orderDiscount || 0);
  return Math.max(0, profSubtotal - discountAmount * profShare);
};
// Business Volume = realized Professional Fee revenue minus each service's fixed internal cost
// (admin-configurable per service, state.serviceCosts — e.g. Office Space Assistance always costs
// the business 2,000 QAR to deliver, whatever the client is charged). Charged once per transaction,
// flat, no matter how many line items of that service appear on the quotation — not scaled by qty.
const costForItems = (items, serviceCosts) => {
  const services = new Set((items || []).map((it) => it.service).filter(Boolean));
  return [...services].reduce((a, s) => a + Number((serviceCosts || {})[s] || 0), 0);
};
const quoteBusinessVolume = (q, serviceCosts) =>
  Math.max(0, professionalFeeAmount(q.items, q.orderDiscount, q.feeType, q.orderDiscountType) - costForItems(q.items, serviceCosts));
// How much of what's been paid on an invoice actually counts toward its Professional Fee balance.
// A payment on a Mixed (Professional + Government Fee) invoice can be split between the two (see
// RecordInvoicePaymentModal) — only the Professional Fee portion should ever reduce what's being
// chased for collection. Falls back to the full payment amount for any payment recorded before
// that split existed (pfAmount null), preserving its original behavior exactly.
const paidTowardProfessionalFee = (inv) => (inv.payments || []).reduce((a, p) => a + (p.pfAmount != null ? Number(p.pfAmount) : Number(p.amount)), 0);
// Same Professional-Fee-only rule, but for a single payment rather than an invoice's whole
// history — used wherever a "payment collected" total gets added up across many invoices (the
// Dashboard's "Payment collected" KPI and its 6-month chart). Unlike paidTowardProfessionalFee
// above, a Government-Fee-only invoice (professionalFeeAmount 0) can't fall back to the full
// amount when pfAmount is null — that fallback exists for mixed invoices predating the PF/GF
// split, and would otherwise count a pure Government Fee payment (pure pass-through, never real
// revenue) as if it were Professional Fee income.
const pfPortionOfPayment = (inv, p) => p.pfAmount != null ? Number(p.pfAmount) : (Number(inv.professionalFeeAmount || 0) > 0.005 ? Number(p.amount) : 0);
// True once an invoice's two fee types are both actually present — only then does a payment need
// to be split between them (see RecordInvoicePaymentModal / EditInvoicePaymentModal).
const isMixedFeeInvoice = (inv) => Math.max(0, Number(inv.amount) - Number(inv.professionalFeeAmount)) > 0.005 && Number(inv.professionalFeeAmount) > 0.005;
// What a client still actually owes on one invoice — mirrors the backend's recalcInvoiceStatus
// exactly: a Professional-Fee-bearing invoice chases only its Professional Fee portion (Government
// Fee is a pass-through, split out via resolveFeeSplit but never chased as revenue — see
// pfPortionOfPayment above); a pure Government Fee invoice (professionalFeeAmount 0) has nothing
// Professional Fee to collect, so it falls back to the full invoice amount instead — same as
// recalcInvoiceStatus's own fallback. Without this fallback a pure Government Fee invoice's
// balance always reads 0, hiding "Record payment" forever even though the client still owes the
// pass-through charge.
const invoiceBalance = (inv) => {
  const pf = Number(inv.professionalFeeAmount || 0);
  if (pf > 0.005) return Math.max(0, pf - paidTowardProfessionalFee(inv));
  const paid = (inv.payments || []).reduce((a, p) => a + Number(p.amount), 0);
  return Math.max(0, Number(inv.amount) - paid);
};
// Single-quotation model: a quotation's real fee-type makeup can now be a mix — this reflects
// that in badges/exports instead of a possibly-misleading single "Professional Fee" label.
const quotationFeeTypeLabel = (q) => {
  const items = q.items || [];
  const effectiveType = (it) => it.feeType || q.feeType || "Professional Fee";
  const hasGov = items.some((it) => effectiveType(it) === "Government Fee");
  const hasProf = items.some((it) => effectiveType(it) !== "Government Fee");
  if (hasGov && hasProf) return "Professional + Government Fee";
  if (hasGov) return "Government Fee";
  return "Professional Fee";
};
// IDs are always "AGBS" + a 2-letter entity code + a sequential number (see nextSequentialId in
// src/utils/helpers.js) — AGBSQS10220 splits into AGBS/QS/10220. Mirrors formatQuoteNumber in
// src/utils/quotationPdf.js so the on-screen preview always matches the real generated PDF.
const formatQuoteNumber = (id) => {
  const m = /^([A-Z]{4})([A-Z]{2})(\d+)$/.exec(id || "");
  return m ? `${m[1]}/${m[2]}/${m[3]}` : id;
};
// Turns a subscription tier (Subscriptions module — see mapTier in mappers.js) into the note a
// quotation's package line item should show, so a Basic-tier quotation actually reads differently
// from a Gold-tier one instead of every package sharing one generic description. Joined with " · "
// rather than newlines — the Note field it lands in is a single-line <input>, which silently
// strips embedded line breaks (the HTML value-sanitization algorithm for text inputs), so a
// newline-joined string would render as one unseparated run-on line.
const tierEntitlementsNote = (tier) => {
  if (!tier) return "";
  const bits = [
    tier.companySize && `For companies with ${tier.companySize}`,
    tier.transactionsIncluded != null && `${tier.transactionsIncluded} transactions included`,
    tier.hukoomiServices && `Hukoomi services: ${tier.hukoomiServices}`,
    tier.trainingSessions ? `${tier.trainingSessions} training session${tier.trainingSessions === 1 ? "" : "s"}${tier.trainingTeamMembers ? ` for up to ${tier.trainingTeamMembers} team members` : ""}` : null,
    tier.legalAdvising ? `${tier.legalAdvising} legal advising session${tier.legalAdvising === 1 ? "" : "s"}` : null,
    tier.dedicatedPro && "Dedicated PRO officer included",
    tier.translationPages ? `${tier.translationPages} translation pages included` : null,
    ...(tier.extraFeatures || []),
  ].filter(Boolean);
  return bits.join(" · ");
};
const quotationFeeTypeTone = (q) => {
  const label = quotationFeeTypeLabel(q);
  return label === "Government Fee" ? "neutral" : label === "Professional + Government Fee" ? "info" : "success";
};

// Light background bands so a Government Fee section and a Professional Fee section are visually
// obvious at a glance — in the builder, the templates editor, the "Current view" tab, the PDF
// preview, and the actual generated PDF (see the matching hex values in quotationPdf.js). Chosen
// to sit clearly apart from all three quotation themes' own tint colors (gray/teal/gold).
const GOV_FEE_BG = "#E7F0FB";
const PROF_FEE_BG = "#EAF7EF";

// Shared classification for the Government Fee Total / Professional Fee Total split shown on a
// quotation document — distinct from professionalFeeAmount above, which drives business volume/
// incentive math and is deliberately left untouched. Trusts a line's own feeType when it's
// actually set; only when it's blank does it fall back to matching "government"/"professional" in
// the line's category text, and finally to the quotation's whole-document fee type for a line with
// neither — covers older quotations/templates whose items were never individually tagged.
const isGovFeeLine = (it, quotationFeeType) => {
  if (it.feeType) return it.feeType === "Government Fee";
  const cat = (it.category || "").toLowerCase();
  if (cat.includes("government")) return true;
  if (cat.includes("professional")) return false;
  return (quotationFeeType || "Professional Fee") === "Government Fee";
};

// Category-ordered split of a line-item list's total. The two totals are ordered to match
// whichever classification actually appears first among the items, so reordering items in the
// builder/template editor also reorders the totals shown underneath them.
const govProfSplit = (items, quotationFeeType) => {
  const lineAmount = (it) => it.qty * it.price * (1 - (it.discountPct || 0) / 100);
  const subtotal = items.reduce((a, it) => a + lineAmount(it), 0);
  const govTotal = items.filter(it => isGovFeeLine(it, quotationFeeType)).reduce((a, it) => a + lineAmount(it), 0);
  const profTotal = subtotal - govTotal;
  const firstGovIdx = items.findIndex(it => isGovFeeLine(it, quotationFeeType));
  const firstProfIdx = items.findIndex(it => !isGovFeeLine(it, quotationFeeType));
  const govFirst = firstGovIdx !== -1 && (firstProfIdx === -1 || firstGovIdx < firstProfIdx);
  return { subtotal, govTotal, profTotal, govFirst };
};

// Past line items across every quotation ever created, grouped by description, so the item
// editor can suggest "what we charged last time" while typing instead of starting from a blank
// field — most-used first, straight off raw quotation history rather than a separately
// maintained catalog, so it reflects actual billing without anyone having to curate it.
const buildItemSuggestions = (quotations, isGov) => {
  const byDesc = new Map();
  [...quotations]
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .forEach(q => {
      (q.items || []).forEach(it => {
        const desc = (it.description || "").trim();
        if (!desc || isGovFeeLine(it, q.feeType) !== isGov) return;
        const key = desc.toLowerCase();
        if (!byDesc.has(key)) byDesc.set(key, { description: desc, note: it.note || "", price: Number(it.price) || 0, count: 1 });
        else byDesc.get(key).count++;
      });
    });
  return [...byDesc.values()].sort((a, b) => b.count - a.count);
};

// Grows to fit its full value instead of clipping it behind an internal scrollbar — used for the
// item note (can run to several lines, e.g. a Professional Fee's inclusions list) and anywhere
// else a fixed-rows textarea would otherwise hide part of what's actually typed.
function AutoGrowTextarea({ value, onChange, style, placeholder }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [value]);
  return (
    <textarea ref={ref} rows={1} style={{ ...style, resize: "none", overflow: "hidden", display: "block" }}
      value={value} onChange={onChange} placeholder={placeholder} />
  );
}

// Freeform description field with a dropdown of past items (see buildItemSuggestions) filtered
// as you type — picking one fills description, note and price together instead of just the text,
// since those three usually travel as a set for a given billed item. The dropdown is portaled out
// of the fee-type block (DOC_CARD is deliberately overflow:hidden for its rounded corners, which
// would otherwise clip — and make unclickable — a plain absolutely-positioned dropdown), but into
// the app's own .agw root rather than document.body: .agw is where every themed CSS custom
// property (--surface, --hair, --ink-soft, ...) is actually defined, so a portal outside it reads
// those as unset and renders with transparent/default styling instead of the app's real theme.
function ItemDescriptionInput({ value, onChange, onPick, suggestions, style, placeholder }) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState(null);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  // Flips the dropdown above the input, and clamps its height to whichever side it opens on,
  // when there isn't enough room below — a plain "always below" position (the old behavior) ran
  // off the bottom of the viewport for a row near the end of a long item list (e.g. a 10th
  // Professional Fee item), rendering the dropdown invisible below the fold even though it was
  // technically open.
  const recalc = () => {
    if (!inputRef.current) return;
    const r = inputRef.current.getBoundingClientRect();
    const margin = 4, maxDropdownHeight = 220;
    const spaceBelow = window.innerHeight - r.bottom - margin;
    const spaceAbove = r.top - margin;
    const openUpward = spaceBelow < maxDropdownHeight && spaceAbove > spaceBelow;
    setRect({
      left: r.left, width: r.width, openUpward,
      top: openUpward ? undefined : r.bottom + margin,
      bottom: openUpward ? (window.innerHeight - r.top + margin) : undefined,
      maxHeight: Math.max(120, Math.min(maxDropdownHeight, openUpward ? spaceAbove : spaceBelow)),
    });
  };

  // Auto-grows to fit the full description instead of scrolling its text sideways inside a fixed
  // single line — a long item description is then always fully visible, wrapped, never clipped.
  const autosize = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  };

  useEffect(() => { autosize(); if (open) recalc(); }, [value]);

  useEffect(() => {
    if (!open) return;
    recalc();
    window.addEventListener("scroll", recalc, true);
    window.addEventListener("resize", recalc);
    return () => {
      window.removeEventListener("scroll", recalc, true);
      window.removeEventListener("resize", recalc);
    };
  }, [open]);

  useEffect(() => {
    const onDocMouseDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  const query = value.trim().toLowerCase();
  const results = (query ? suggestions.filter(s => s.description.toLowerCase().includes(query)) : suggestions).slice(0, 8);
  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <textarea ref={inputRef} rows={1} style={{ ...style, resize: "none", overflow: "hidden", display: "block" }}
        value={value} placeholder={placeholder}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} />
      {open && results.length > 0 && rect && createPortal(
        <div className="agw-card" style={{ position: "fixed", zIndex: 1000, top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width, padding: 6, maxHeight: rect.maxHeight, overflowY: "auto", boxShadow: "0 8px 24px rgba(0,0,0,.18)" }}>
          {results.map((s, i) => (
            <div key={i} style={{ padding: "7px 8px", borderRadius: 6, cursor: "pointer" }}
              onMouseDown={e => { e.preventDefault(); onPick(s); setOpen(false); }}>
              <div style={{ fontSize: 12.5 }}>{s.description}</div>
              <div style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 1 }}>QAR {s.price.toFixed(2)}{s.count > 1 ? ` · used ${s.count}×` : ""}</div>
            </div>
          ))}
        </div>,
        document.querySelector(".agw") || document.body
      )}
    </div>
  );
}

// Mirrors quoteTotal in src/utils/helpers.js. itemDiscountTotal is what each line's own
// discountPct already folded silently into its Amount — broken out here so it can be shown as
// its own line instead of just vanishing into Sub Total. orderDiscountType picks how
// orderDiscount is applied: a flat QAR amount (default) or a percentage of Sub Total.
const quoteTotals = (items, orderDiscount, orderDiscountType) => {
  const grossSubtotal = items.reduce((a, it) => a + it.qty * it.price, 0);
  const subtotal = items.reduce((a, it) => a + it.qty * it.price * (1 - (it.discountPct || 0) / 100), 0);
  const itemDiscountTotal = grossSubtotal - subtotal;
  const pct = Math.min(100, Math.max(0, orderDiscount || 0));
  const discountAmount = orderDiscountType === "percent" ? subtotal * (pct / 100) : (orderDiscount || 0);
  return { grossSubtotal, subtotal, itemDiscountTotal, discountAmount, total: Math.max(0, subtotal - discountAmount) };
};

// Where a record originally came from. "Assigned" = the Lead Manager handed this lead to its owner
// (assignedAt is only ever stamped on a central-distribution hand-off — see leads.routes.js);
// "Self-sourced" = the owner brought it in themselves. Deals and quotations inherit the label by
// tracing back lead <- deal <- quotation, so origin follows the whole chain rather than stopping at
// the Leads page. Returns "—" when the chain can't be resolved (e.g. a directly-created quotation
// with no deal, or a lead owned by someone else and therefore not in this user's scoped state).
const ORIGIN_ASSIGNED = "Assigned";
const ORIGIN_SELF = "Self-sourced";
const leadOrigin = (lead) => (!lead ? "—" : lead.assignedAt ? ORIGIN_ASSIGNED : ORIGIN_SELF);
const dealOrigin = (state, deal) => leadOrigin(deal?.leadId ? state.leads.find(l => l.id === deal.leadId) : null);
const quotationOrigin = (state, q) => dealOrigin(state, q?.dealId ? state.deals.find(d => d.id === q.dealId) : null);
const originTone = (origin) => (origin === ORIGIN_ASSIGNED ? "info" : "neutral");
const daysFromNow = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0,10); };

// Fills a saved email_templates row's {{placeholder}} tokens for a staff-composed default (see
// Settings > Email Templates) — mirrors renderTemplate in src/utils/helpers.js. Falls back to
// `fallback` (the previous hardcoded default) if the template isn't loaded yet or doesn't exist,
// so the compose modal is never blank while state.emailTemplates is still fetching.
function emailTemplateFor(state, key, vars, fallback) {
  const tpl = state?.emailTemplates?.find(t => t.key === key);
  if (!tpl) return fallback;
  const render = (str) => (str || "").replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] ?? ""));
  return { subject: render(tpl.subject), body: render(tpl.body) };
}
// Whole days elapsed since a date (0 = today) — used as a simple aging indicator, e.g. how long
// a job card has been open.
const daysSince = (s) => Math.max(0, Math.floor((Date.now() - new Date(s).setHours(0,0,0,0)) / 86400000));

// A fixed palette of light background tints for Job Cards, so scanning a busy Kanban board for
// "all the PRO Services jobs" is a color-matching glance instead of reading every card's service
// line. Assigned by each service's position in the admin-configured services list (state.services)
// rather than a hash of its name — a hash into a palette this size collides constantly once there
// are more than a handful of services (e.g. "Bank Account Opening" and "PRO Services" used to land
// on the exact same color), while an index only repeats once you actually run out of colors.
const JOB_CATEGORY_COLORS = ["#EAF7EF", "#E7F0FB", "#FDF3E4", "#F5EAFB", "#FCEBEB", "#E7FBF7", "#FBF3E1", "#EFEAFB", "#FDE8F0", "#E9F5E1", "#F0E9FB", "#E1F5F5"];
const jobCategoryColor = (service, services) => {
  if (!service) return null;
  const idx = (services || []).indexOf(service);
  if (idx !== -1) return JOB_CATEGORY_COLORS[idx % JOB_CATEGORY_COLORS.length];
  // Unknown to the current services list (e.g. a legacy job card whose service was since renamed
  // or removed) — fall back to a name hash so it's at least stable, just not collision-free.
  let hash = 0;
  for (let i = 0; i < service.length; i++) hash = (hash * 31 + service.charCodeAt(i)) >>> 0;
  return JOB_CATEGORY_COLORS[hash % JOB_CATEGORY_COLORS.length];
};

// Tints a kanban column by the status it represents, reusing the exact same semantic tint tokens
// that color every Stamp badge elsewhere (see statusTone, ui.jsx) — so a column's background always
// matches the status badges of the cards inside it, rather than introducing a second, unrelated
// color language. Without this, every column on the Leads/Deals boards shared one flat neutral
// background, making them hard to tell apart at a glance (especially once scrolled past the
// header row). "neutral"/unmapped statuses fall back to the column's own default background —
// returning null rather than a visible color for those keeps an unstyled status from standing out
// as if it were an error state.
const STATUS_TONE_TINT = { info: "var(--info-tint)", warning: "var(--warning-tint)", gold: "var(--gold-tint)", danger: "var(--danger-tint)", success: "var(--success-tint)" };
const statusColumnTint = (status) => STATUS_TONE_TINT[statusTone(status)] || null;
// Same idea, one level down: a status-colored card border so individual cards stay visually
// separated from each other even sitting on their own column's tint. Uses the solid tone color
// (not the pale -tint) — unlike the tints, these aren't redeclared for dark mode, so they read the
// same accent in both themes rather than needing a parallel dark-mode color to keep in sync.
const STATUS_TONE_BORDER = { info: "var(--info)", warning: "var(--warning)", gold: "var(--gold)", danger: "var(--danger)", success: "var(--success)" };
const statusCardBorder = (status) => STATUS_TONE_BORDER[statusTone(status)] || null;

// Matches a job card (or anything else with {customerId, customer}) to a subscription's customer.
// Prefers the linked customer_id — immune to the customer name being retyped, renamed, or just
// carrying stray whitespace (real data has both: e.g. the customers row "Stanford International "
// with a trailing space, vs. a subscription's own `customer` snapshot taken without it, which made
// every name match silently fail) — and only falls back to an exact name match for older records
// created before job_cards.customer_id / customer_subscriptions.customer_id existed.
const sameSubCustomer = (x, sub) => (x.customerId && sub.customerId) ? x.customerId === sub.customerId : x.customer === sub.customer;

// A job card's own service can be anything (PRO Services, Bank Account Opening, ...) even when its
// customer is separately enrolled in the Growth Partner Program subscription — this flags that
// enrollment regardless of what this particular job is for, same "still paying for the plan" rule
// subTransactionsUsed/subStatusOf already use elsewhere. `job` is {customer, customerId} — pass the
// job card itself (or an equivalent shape) rather than a bare name, so the match survives a renamed
// or whitespace-mismatched customer — see sameSubCustomer.
const isGrowthPartnerCustomer = (state, job) =>
  state.subscriptions.some(s => sameSubCustomer(job, s) && s.plan === "Growth Partner Program" && !["Cancelled","Expired"].includes(subStatusOf(s)));

// Any customer with an active (not Cancelled/Expired) subscription, whichever plan it's for — used
// purely to badge their job cards so staff can spot at a glance that this customer is a subscriber,
// same as isGrowthPartnerCustomer above but not limited to that one plan. Billing-affecting logic
// (the plan's transaction allowance / "Extra Job" flag below) stays scoped to Growth Partner
// Program specifically — generalizing that would change allowance math, not just a badge.
const activeSubscriptionFor = (state, job) =>
  state.subscriptions.find(s => sameSubCustomer(job, s) && !["Cancelled","Expired"].includes(subStatusOf(s)));

// How many job cards this customer has in total (any status) — shown next to the subscription
// badge so staff can gauge a subscriber's workload at a glance without leaving the Job Cards
// screen. sameSubCustomer works here too since a job card is already shaped like {customer,
// customerId}.
const jobCountForCustomer = (state, job) =>
  state.jobCards.filter(j => sameSubCustomer(job, j)).length;

// A Growth Partner customer's routine, included services are created directly (no sales order —
// see job_cards.routes.js POST /direct) and are what the plan's own transaction allowance meters.
// A job card that instead went through its own quotation -> sales order -> invoice is a separate,
// out-of-scope deal the customer paid for on top of the flat subscription fee — it shouldn't eat
// into that allowance, and the Job Cards screens flag it as "Extra Job" so nobody mistakes it for
// one of the plan's included transactions. Excludes the plan's own onboarding job (its service is
// literally "Growth Partner Program") even if that one was itself sold through a sales order.
const isExtraJobForGrowthPartner = (state, job) =>
  !!job.salesOrderId && job.service !== "Growth Partner Program" && isGrowthPartnerCustomer(state, job);

function ExtraJobBadge({ big }) {
  return (
    <span className="pill" style={big
        ? { background:"var(--info-tint)", color:"var(--info)", fontSize:12, padding:"4px 10px 4px 8px", display:"inline-flex", alignItems:"center", gap:5 }
        : { background:"var(--info-tint)", color:"var(--info)", fontSize:10, padding:"3px 8px 3px 6px", flexShrink:0, display:"inline-flex", alignItems:"center", gap:4 }}
      title="Billed separately through its own quotation, sales order and invoice — doesn't count toward this customer's Growth Partner transaction allowance">
      <Briefcase size={big ? 15 : 13} strokeWidth={2.25}/>Extra Job
    </span>
  );
}

// Identifies which subscription a job card's customer belongs to, whatever the plan — the tier
// (e.g. "Silver") is more useful at a glance than the plan name when there is one, since a job
// card's own service often isn't the plan's name (see activeSubscriptionFor above).
function SubscriptionBadge({ sub, big, jobCount }) {
  if (!sub) return null;
  const jobCountLabel = jobCount != null ? `${jobCount} job${jobCount === 1 ? "" : "s"}` : null;
  return (
    <span className="pill" style={big
        ? { background:"var(--gold-tint)", color:"var(--gold-dark)", fontSize:12, padding:"4px 10px 4px 8px", display:"inline-flex", alignItems:"center", gap:5 }
        : { background:"var(--gold-tint)", color:"var(--gold-dark)", fontSize:10, padding:"3px 8px 3px 6px", flexShrink:0, display:"inline-flex", alignItems:"center", gap:4 }}
      title={`Subscription customer — ${sub.plan}${sub.tier ? " · " + sub.tier : ""}${jobCountLabel ? ` — ${jobCountLabel} on file` : ""}`}>
      <Award size={big ? 18 : 16} fill="var(--gold)" fillOpacity={0.35} strokeWidth={2.25}/>{big ? sub.plan : (sub.tier || sub.plan)}
      {jobCountLabel && <span style={{ opacity:.75 }}>· {jobCountLabel}</span>}
    </span>
  );
}

const JOB_AGE_BUCKETS = [
  { key: "0-3", label: "0–3 days old", test: (d) => d <= 3 },
  { key: "4-7", label: "4–7 days old", test: (d) => d >= 4 && d <= 7 },
  { key: "8-14", label: "8–14 days old", test: (d) => d >= 8 && d <= 14 },
  { key: "15-30", label: "15–30 days old", test: (d) => d >= 15 && d <= 30 },
  { key: "30+", label: "30+ days old", test: (d) => d > 30 },
];

let seq = 1000;
const nextId = (prefix) => prefix + "-" + (++seq);


/* ---------------------------------------------------------------------- */
/* SHARED UI BITS                                                         */
/* ---------------------------------------------------------------------- */

function docState(expiry) {
  const days = Math.ceil((new Date(expiry) - new Date()) / 86400000);
  if (days < 0) return { label: "Expired", cls: "stamp-danger" };
  if (days <= 30) return { label: `Expires in ${days}d`, cls: "stamp-warning" };
  return { label: "Valid", cls: "stamp-success" };
}

// The logo's "GATE" text is the same navy as the sidebar background, so it needs a light
// backing to stay readable — a soft, generously-rounded pill rather than a hard-edged card.
function BrandLogo({ scale = 1, onDark = false }) {
  return (
    <div style={onDark ? { display: "inline-block", background: "#fff", borderRadius: 999, padding: `${9*scale}px ${18*scale}px` } : undefined}>
      <img src="/logo-address-gateway.png" alt="Address Gateway Business Services" style={{ display: "block", height: 34 * scale, width: "auto" }} />
    </div>
  );
}

function ThemePicker({ value, onChange }) {
  return (
    <div style={{ display:"flex", gap:10 }}>
      {QUOTE_THEME_KEYS.map(key => {
        const t = QUOTE_THEMES[key];
        const active = value === key;
        return (
          <button key={key} type="button" onClick={()=>onChange(key)} title={t.label}
            style={{
              display:"flex", alignItems:"center", gap:6, padding:"5px 10px 5px 6px", borderRadius:20,
              border: active ? `1.5px solid ${t.headerBg}` : "1px solid var(--hair)",
              background: active ? t.totalBg : "var(--surface)", cursor:"pointer", fontSize:12,
            }}>
            <span style={{ width:16, height:16, borderRadius:"50%", background:t.headerBg, display:"inline-block", flexShrink:0 }} />
            <span style={{ color: active ? t.totalText : "var(--ink)", fontWeight: active ? 600 : 400 }}>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function EmailCustomerModal({ customerName, customerEmail, employees=[], defaultSubject="", defaultBody="", dispatch, onSend, onClose }) {
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(defaultBody);
  const [ccIds, setCcIds] = useState([]);
  const [ccPick, setCcPick] = useState("");
  const hasEmail = !!customerEmail;

  const addCc = () => { if (ccPick && !ccIds.includes(ccPick)) setCcIds([...ccIds, ccPick]); setCcPick(""); };
  const removeCc = (id) => setCcIds(ccIds.filter(x => x !== id));

  return (
    <Modal title="Email to customer" sub="Review the content before sending." onClose={onClose} width={520}>
      <div className="field"><label>To</label>
        <input value={hasEmail ? `${customerName} <${customerEmail}>` : customerName} disabled style={{ background:"var(--page)", color: hasEmail ? "inherit" : "var(--danger)" }} />
      </div>
      {!hasEmail && <div className="side-note" style={{marginTop:0}}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>No email on file for this customer — add one on their profile first.</div>}

      <div className="field">
        <label>Cc (internal team members, optional)</label>
        <div style={{ display:"flex", gap:6 }}>
          <select value={ccPick} onChange={e=>setCcPick(e.target.value)} style={{ flex:1 }}>
            <option value="">Select a team member...</option>
            {employees.filter(e => !ccIds.includes(e.id)).map(e => <option key={e.id} value={e.id}>{e.name} — {e.designation}</option>)}
          </select>
          <button type="button" className="btn btn-sm" onClick={addCc} disabled={!ccPick}>Add</button>
        </div>
        {ccIds.length > 0 && (
          <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginTop:8 }}>
            {ccIds.map(id => {
              const emp = employees.find(e => e.id === id);
              return (
                <span key={id} className="pill" style={{ display:"inline-flex", alignItems:"center", gap:5 }}>
                  {emp?.name}
                  <button type="button" onClick={()=>removeCc(id)} style={{ border:"none", background:"none", cursor:"pointer", padding:0, display:"flex", color:"var(--ink-soft)" }}><X size={11}/></button>
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="field"><label>Subject</label><input value={subject} onChange={e=>setSubject(e.target.value)} /></div>
      <div className="field"><label>Message</label><textarea rows={6} value={body} onChange={e=>setBody(e.target.value)} /></div>
      <div className="side-note" style={{ marginTop:0 }}>Check the recipient, cc list and wording above — this can't be unsent once you confirm.</div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!hasEmail || !subject.trim()} onClick={()=>{
          const ccNames = ccIds.map(id => employees.find(e=>e.id===id)?.name).filter(Boolean);
          onSend({ subject, body, ccNames });
          onClose();
        }}><Mail size={14}/> Confirm & send</button>
      </div>
    </Modal>
  );
}

function AddServiceOptionModal({ dispatch, onClose, onCreated }) {
  const [name, setName] = useState("");
  return (
    <Modal title="Add service" sub="Adds a new service option across Leads, Deals, Quotations and Job Cards." onClose={onClose}>
      <div className="field"><label>Service name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Trademark Registration" autoFocus /></div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!name.trim()} onClick={()=>{
          dispatch({ type:"ADD_SERVICE_OPTION", name: name.trim() });
          onClose();
          if (onCreated) onCreated(name.trim());
        }}>Add service</button>
      </div>
    </Modal>
  );
}

// `big` renders a full-size primary button instead of the small inline pill — used for a
// customer's one shared cloud folder link (prominent, in the modal header) vs. the compact
// per-row style still used for employee/staff document links elsewhere.
function CloudLinkButton({ url, onSave, big=false }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(url || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // onSave (a dispatch call) was previously fired without awaiting or catching it — a save that
  // failed (e.g. the server rejecting a non-URL value) closed the edit box with zero indication
  // anything went wrong, silently reverting to whatever was there before.
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await onSave(val.trim());
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };
  if (editing) {
    return (
      <span style={{ display:"inline-flex", flexDirection:"column", gap:4, alignItems:"flex-start" }} onClick={e=>e.stopPropagation()}>
        <span style={{ display:"inline-flex", gap:4, alignItems:"center" }}>
          <input style={{ width: big?260:170, border:"1px solid var(--hair)", borderRadius:8, padding: big?"7px 10px":"3px 6px", fontSize: big?13:11.5 }}
            placeholder="Paste cloud folder link" value={val} onChange={e=>setVal(e.target.value)} autoFocus />
          <button className={big?"btn":"btn btn-sm btn-ghost"} disabled={saving} onClick={save}><Check size={big?14:12}/></button>
          <button className={big?"btn":"btn btn-sm btn-ghost"} disabled={saving} onClick={()=>{ setEditing(false); setError(""); }}><X size={big?14:12}/></button>
        </span>
        {error && <span style={{ fontSize:11.5, color:"var(--danger)" }}>{error}</span>}
      </span>
    );
  }
  return url ? (
    <span style={{ display:"inline-flex", alignItems:"center", gap:4 }} onClick={e=>e.stopPropagation()}>
      <a href={url} target="_blank" rel="noreferrer" className={big?"btn btn-primary":"pill"} style={big?undefined:{ display:"inline-flex", alignItems:"center", gap:4, color:"var(--info)", textDecoration:"none" }}>
        <Link2 size={big?15:11}/> {big?"Open cloud folder":"Cloud file"}
      </a>
      <button className={big?"btn":"btn btn-sm btn-ghost"} style={big?undefined:{ fontSize:11, padding:"3px 7px" }} onClick={()=>setEditing(true)}>Edit</button>
    </span>
  ) : (
    <button className={big?"btn btn-primary":"btn btn-sm btn-ghost"} onClick={(e)=>{ e.stopPropagation(); setEditing(true); }}><Link2 size={big?15:11}/> {big?"Add cloud folder link":"Add link"}</button>
  );
}

// A quote/order line item's note is often typed as a numbered list ("1 - ... 2 - ... 3 - ...")
// but the field used to be a single-line input with nowhere to press Enter, so every point ran
// together as one squished paragraph. Splits onto its own line before each "N - " marker (and
// respects any real line breaks already in the text, from the multi-line field notes are typed
// into now) — a best-effort heuristic on existing data, not a guaranteed-perfect parser, since a
// stray number-dash elsewhere in the sentence (e.g. a price range) would also split.
// (?<!\d) keeps a multi-digit code like "331295 - Repair..." from being torn apart mid-number —
// without it, "5 - " inside "...295 - ..." looks like its own list marker too.
const splitNoteLines = (note) => note ? note.split(/\n|(?<!\d)(?=\d{1,2}\s*-\s)/g).map(s => s.trim()).filter(Boolean) : [];
// `bullet` prefixes each line with "• " — used for Professional Fee items only (Government Fee
// items keep plain lines), matching how a "PROFESSIONAL FEE IS INCLUSIVE OF THE FOLLOWING:" note
// is meant to read as a bullet list rather than a numbered one.
function NoteLines({ note, style, bullet }) {
  const lines = splitNoteLines(note);
  if (!lines.length) return null;
  return <div style={style}>{lines.map((line, i) => <div key={i}>{bullet ? `• ${line}` : line}</div>)}</div>;
}

// Small "copy to clipboard" icon button — pairs with any piece of contact info (phone, email,
// mobile) so it can be copied without selecting/retyping it. Briefly swaps to a checkmark as
// its own feedback instead of relying on a separate toast.
function CopyButton({ value }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <button type="button" className="btn btn-sm btn-ghost" title={copied ? "Copied!" : `Copy ${value}`} style={{ padding:3 }}
      onClick={(e)=>{
        e.stopPropagation();
        navigator.clipboard.writeText(value).then(()=>{ setCopied(true); setTimeout(()=>setCopied(false), 1500); });
      }}>
      {copied ? <Check size={12} style={{color:"var(--success)"}}/> : <Copy size={12}/>}
    </button>
  );
}

// Inline-editable "Created" date for a Sales Order/Invoice list row — Accounts/Admin correcting
// the recorded date to match when it actually happened (an older paper record entered late, or a
// data-entry mistake), same reasoning as invoice payments' own paidAt override. Click-to-edit
// rather than always showing an input, so everyone else's read-only view stays a plain date.
function EditableCreatedDate({ value, canEdit, onSave }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState((value || "").slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!editing) {
    return (
      <span className="mono" style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}>
        {fmtDate(value)}
        {canEdit && (
          <button type="button" className="btn btn-sm btn-ghost" title="Edit created date" style={{ padding: 2 }}
            onClick={(e) => { e.stopPropagation(); setVal((value || "").slice(0, 10)); setError(""); setEditing(true); }}>
            <Pencil size={11} />
          </button>
        )}
      </span>
    );
  }
  return (
    <span onClick={(e) => e.stopPropagation()} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <input type="date" value={val} onChange={(e) => setVal(e.target.value)} style={{ fontSize: 12, padding: "3px 5px", width: 128 }} />
      <button type="button" className="btn btn-sm" disabled={!val || saving} title="Save" onClick={async () => {
        setSaving(true); setError("");
        try { await onSave(val); setEditing(false); }
        catch (err) { setError(err instanceof ApiError ? err.message : "Couldn't save — please try again."); }
        finally { setSaving(false); }
      }}><Check size={12} /></button>
      <button type="button" className="btn btn-sm btn-ghost" title="Cancel" onClick={() => setEditing(false)}><X size={12} /></button>
      {error && <span style={{ color: "var(--danger)", fontSize: 11 }}>{error}</span>}
    </span>
  );
}

// A quotation's customer name, clickable through to that customer's profile card — matched by
// name since quotations only store the customer as a text snapshot (same lookup used elsewhere,
// e.g. QuoteDetailModal's customerEmail). Falls back to plain text if no matching customer record
// exists (e.g. it was since removed) rather than rendering a dead link.
function CustomerNameLink({ name, state, onOpen }) {
  const cust = state?.customers.find(c => c.name === name);
  if (!cust) return <>{name}</>;
  return (
    <button type="button" onClick={(e)=>{ e.stopPropagation(); onOpen(cust); }}
      style={{ background:"none", border:"none", padding:0, font:"inherit", color:"var(--brand)", textDecoration:"underline", cursor:"pointer" }}>
      {name}
    </button>
  );
}

/* ---------------------------------------------------------------------- */
/* NAV CONFIG                                                             */
/* ---------------------------------------------------------------------- */

const NAV = [
  { group: "Overview", items: [{ key: "dashboard", label: "Dashboard", icon: LayoutDashboard, roles: "all" }] },
  { group: "CRM", items: [
    // Ops Manager/Ops Member see these too now — scoped server-side to just their own (a lead
    // they added via the Dashboard quick-add, and whatever deal/quotation grows out of it), the
    // same "own data only" restriction a plain Sales Exec already has — not full team access.
    { key: "leads", label: "Leads", icon: Users, roles: [...ADMIN_LIKE,"sales_manager","sales_exec","ops_manager","ops_member","pro_head","pro"] },
    { key: "deals", label: "Deals", icon: Handshake, roles: [...ADMIN_LIKE,"sales_manager","sales_exec","ops_manager","ops_member","pro_head","pro"] },
    { key: "quotations", label: "Quotations", icon: FileText, roles: [...ADMIN_LIKE,"sales_manager","sales_exec","ops_manager","ops_member","pro_head","pro"] },
    { key: "activityFinder", label: "Activity Finder", icon: Search, roles: "all" },
  ]},
  { group: "Customer & KYC", items: [
    // All three route to the same CustomersPage, each remounting it with a different starting
    // Category filter (see initialCategoryFilter) — so the sidebar itself shows which of the
    // three you're looking at, instead of one plain "Customers & KYC" entry that can't reflect
    // which filter is active. The in-page Category dropdown still works normally from there.
    // moduleKey stays "customers" on all three (matches the backend's own module string in
    // requireRoleOrModuleEdit/hasModuleEdit, customers.routes.js) — `key` is only for routing and
    // sidebar highlighting. Splitting `key` into three without this, visibility for every
    // non-admin user with an existing Module Access grant on "customers" broke outright, since
    // that grant is stored per user_id+module and had nothing to match against the new keys.
    { key: "customersAddressGateway", moduleKey: "customers", moduleLabel: "Customer & KYC", label: "Address Gateway", icon: UserCheck, roles: [...ADMIN_LIKE,"sales_manager","sales_exec","accounts","ops_manager","pro_head","pro"] },
    { key: "customersOthers", moduleKey: "customers", label: "Others", icon: UserCheck, roles: [...ADMIN_LIKE,"sales_manager","sales_exec","accounts","ops_manager","pro_head","pro"] },
    { key: "customersAll", moduleKey: "customers", label: "All Customers", icon: UserCheck, roles: [...ADMIN_LIKE,"sales_manager","sales_exec","accounts","ops_manager","pro_head","pro"] },
    { key: "onboardingTemplates", moduleKey: "customers", label: "Onboarding", icon: FileText, roles: [...ADMIN_LIKE,"sales_manager","sales_exec","accounts","ops_manager","pro_head","pro"] },
  ]},
  { group: "Finance", items: [
    { key: "orders", label: "Sales Orders", icon: ShoppingCart, roles: [...ADMIN_LIKE,"sales_manager","accounts"] },
    { key: "invoices", label: "Invoices", icon: Receipt, roles: [...ADMIN_LIKE,"accounts","sales_manager"] },
    { key: "companyFinance", label: "Company Finance", icon: Landmark, roles: [...ADMIN_LIKE,"accounts"] },
    { key: "bankAccountDetails", label: "Bank Account Details", icon: Landmark, roles: [...ADMIN_LIKE,"accounts"] },
  ]},
  // Deliberately its own group, not nested under Finance — a simple room/rent ledger for renting
  // office space out to third parties, unrelated to the company's own Cheques/Software Subscriptions.
  { group: "Tenant Management", items: [
    { key: "tenants", label: "Tenant Management", icon: Building2, roles: [...ADMIN_LIKE,"accounts"] },
  ]},
  { group: "Operations", items: [
    { key: "jobs", label: "Job Cards", icon: ClipboardList, roles: [...ADMIN_LIKE,"ops_manager","ops_member","accounts","sales_manager","sales_exec","pro_head","pro"] },
    { key: "tasks", label: "Tasks", icon: ListChecks, roles: "all" },
    // Smart Slide is a separate, external tool (slides.gatewaysmart.com) — this is just a launcher
    // card, not an embedded page, since the CRM has no way to authenticate into it directly.
    { key: "smartSlide", label: "Smart Slide", icon: Presentation, roles: "all" },
  ]},
  { group: "Subscriptions", items: [
    { key: "subscriptions", label: "Subscriptions", icon: Repeat, roles: [...ADMIN_LIKE,"sales_manager","sales_exec","accounts"] },
  ]},
  { group: "People", items: [
    { key: "incentives", label: "Incentives", icon: Coins, roles: "all" },
    { key: "hr", label: "HR", icon: Briefcase, roles: "all" },
    { key: "attendance", label: "Attendance", icon: Clock, roles: "all" },
    { key: "knowledgeBase", label: "Knowledge Base", icon: BookOpen, roles: "all" },
    { key: "employeeOnboarding", label: "Employee Onboarding", icon: ClipboardCheck, roles: "all" },
    { key: "recruitment", label: "Recruitment", icon: UserSearch, roles: [...ADMIN_LIKE,"hr"] },
    { key: "users", label: "Users & Roles", icon: UserCog, roles: ["super_admin","admin"] },
  ]},
  { group: "Data Manager", items: [
    { key: "dataManager", label: "Data Manager", icon: Database, roles: [...ADMIN_LIKE,"data_manager","sales_manager","sales_exec"] },
  ]},
  { group: "Lead Assignment Manager", items: [
    { key: "leadAssignment", label: "Lead Assignment Manager", icon: UserPlus, roles: [...ADMIN_LIKE,"lead_manager","sales_manager"] },
  ]},
  { group: "Insights", items: [
    // Open to every role — every department gets company performance visibility, not just
    // Admin-tier/Sales Manager/Accounts/Executive as before.
    { key: "reports", label: "Reports", icon: BarChart3, roles: "all" },
    { key: "quotationTemplates", label: "Quotation Templates", icon: Files, roles: [...ADMIN_LIKE,"sales_manager"] },
    { key: "templates", label: "Checklist Templates", icon: ListChecks, roles: [...ADMIN_LIKE,"ops_manager","pro_head","pro"] },
    { key: "emailTemplates", label: "Email Templates", icon: Mail, roles: ADMIN_LIKE },
  ]},
  { group: "", items: [
    { key: "notifications", label: "Notifications", icon: Bell, roles: "all" },
    { key: "settings", label: "Settings", icon: SettingsIcon, roles: ["super_admin","admin"] },
  ]},
];

/* ---------------------------------------------------------------------- */
/* LOGIN                                                                   */
/* ---------------------------------------------------------------------- */

function LoadingScreen() {
  return (
    <div className="agw agw-loader">
      <style>{CSS}</style>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div className="agw-loader-mark">
          <div className="agw-loader-ring" />
          <div className="agw-loader-logo">
            <img src="/logo-address-gateway.png" alt="Address Gateway" />
          </div>
        </div>
        <div className="agw-loader-sub"><img src="/logo-smart-crm.png" alt="Smart CRM" /></div>
        <div className="agw-loader-text">Loading your workspace…</div>
      </div>
    </div>
  );
}

// Gates an already-valid session on this device behind Face ID / fingerprint — see faceLock.js
// for why the unlock itself never talks to the server. Shown instead of the app shell whenever
// App()'s `locked` state is true (set on mount when this device has it enabled), so the user
// still has to unlock on every fresh load/reopen, not just once per install.
function FaceLockScreen({ user, onUnlock, onLogout }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const unlock = async () => {
    setBusy(true); setError("");
    try {
      await verifyFaceLock(user.id);
      onUnlock();
    } catch (err) {
      setError(err?.message || "Couldn't verify — please try again.");
    } finally {
      setBusy(false);
    }
  };

  // Prompt automatically on arrival — one less tap for the common case of actually having your
  // face/finger ready, while the button below still covers a cancelled or failed first attempt.
  useEffect(() => { unlock(); }, []);

  return (
    <div className="agw" style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--page)" }}>
      <style>{CSS}</style>
      <div className="agw-card" style={{ width: 340, padding: "32px 26px", textAlign: "center" }}>
        <div style={{ marginBottom: 18, display:"flex", justifyContent:"center" }}><BrandLogo scale={1.05} /></div>
        <div style={{ width:64, height:64, borderRadius:"50%", background:"var(--brand-tint)", color:"var(--brand)",
          display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 16px" }}>
          <Fingerprint size={30} />
        </div>
        <h3 style={{ marginBottom: 4 }}>Welcome back, {user.name?.split(" ")[0] || "there"}</h3>
        <p className="modal-sub">Unlock with Face ID or your fingerprint to continue.</p>
        {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)" }}>{error}</div>}
        <button className="btn btn-primary" disabled={busy} onClick={unlock} style={{ width: "100%", justifyContent: "center", marginTop: 14 }}>
          {busy ? "Verifying…" : "Unlock"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center", marginTop: 10 }} onClick={onLogout}>
          Log out instead
        </button>
      </div>
    </div>
  );
}

const REMEMBER_EMAIL_KEY = "agw_remember_email";

function Login({ onLogin, sessionExpired }) {
  const [mode, setMode] = useState("login"); // "login" | "forgot-email" | "forgot-reset" | "forgot-done"
  const rememberedEmail = (() => { try { return localStorage.getItem(REMEMBER_EMAIL_KEY) || ""; } catch { return ""; } })();
  const [email, setEmail] = useState(rememberedEmail);
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(!!rememberedEmail);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api.auth.login(email, password);
      setToken(res.token);
      // The password itself is never stored here — only the email, so it's ready to fill next
      // time. Saving the actual password is left to the browser's own password manager, via the
      // autoComplete attributes on the fields below.
      try {
        if (rememberMe) localStorage.setItem(REMEMBER_EMAIL_KEY, email);
        else localStorage.removeItem(REMEMBER_EMAIL_KEY);
      } catch {}
      onLogin(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong — please try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async (e) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      const res = await api.auth.forgotPassword(email);
      setInfo(res.message);
      setMode("forgot-reset");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong — please try again.");
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      await api.auth.resetPassword(email, otp, newPassword);
      setMode("forgot-done");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong — please try again.");
    } finally {
      setBusy(false);
    }
  };

  const backToLogin = () => { setMode("login"); setError(""); setInfo(""); setOtp(""); setNewPassword(""); setPassword(""); };

  return (
    <div className="agw" style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--page)" }}>
      <style>{CSS}</style>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />

      {mode === "login" && (
        <form onSubmit={submit} className="agw-card" style={{ width: 360, padding: "28px 26px" }}>
          <div style={{ marginBottom: 22 }}><BrandLogo scale={1.05} /></div>
          <h3 style={{ marginBottom: 4 }}>Sign in</h3>
          <p className="modal-sub">Use your Address Gateway account.</p>
          {sessionExpired && !error && <div className="side-note" style={{ marginTop: 0, marginBottom: 14 }}>Your session has expired. Please sign in again.</div>}
          <div className="field"><label>Email</label><input type="email" name="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} autoFocus required /></div>
          <div className="field"><label>Password</label><input type="password" name="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required /></div>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--ink-soft)", marginTop: 4, cursor: "pointer" }}>
            <input type="checkbox" checked={rememberMe} onChange={e=>setRememberMe(e.target.checked)} /> Remember my email on this device
          </label>
          {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:0 }}>{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy} style={{ width: "100%", justifyContent: "center", marginTop: 8 }}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center", marginTop: 10 }}
            onClick={() => { setMode("forgot-email"); setError(""); }}>Forgot password?</button>
        </form>
      )}

      {mode === "forgot-email" && (
        <form onSubmit={sendCode} className="agw-card" style={{ width: 360, padding: "28px 26px" }}>
          <div style={{ marginBottom: 22 }}><BrandLogo scale={1.05} /></div>
          <h3 style={{ marginBottom: 4 }}>Forgot password</h3>
          <p className="modal-sub">Enter your account email — we'll send a 6-digit reset code.</p>
          <div className="field"><label>Email</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoFocus required /></div>
          {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:0 }}>{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy} style={{ width: "100%", justifyContent: "center", marginTop: 8 }}>
            {busy ? "Sending…" : "Send reset code"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center", marginTop: 10 }} onClick={backToLogin}>Back to sign in</button>
        </form>
      )}

      {mode === "forgot-reset" && (
        <form onSubmit={resetPassword} className="agw-card" style={{ width: 360, padding: "28px 26px" }}>
          <div style={{ marginBottom: 22 }}><BrandLogo scale={1.05} /></div>
          <h3 style={{ marginBottom: 4 }}>Enter reset code</h3>
          <p className="modal-sub">{info || `A code was sent to ${email} if that account exists.`}</p>
          <div className="field"><label>6-digit code</label><input value={otp} onChange={e=>setOtp(e.target.value)} maxLength={6} autoFocus required /></div>
          <div className="field"><label>New password</label><input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="At least 8 characters" required /></div>
          {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:0 }}>{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy} style={{ width: "100%", justifyContent: "center", marginTop: 8 }}>
            {busy ? "Resetting…" : "Reset password"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center", marginTop: 10 }}
            onClick={() => { setMode("forgot-email"); setError(""); }}>Didn't get a code? Try again</button>
        </form>
      )}

      {mode === "forgot-done" && (
        <div className="agw-card" style={{ width: 360, padding: "28px 26px", textAlign: "center" }}>
          <div style={{ marginBottom: 22 }}><BrandLogo scale={1.05} /></div>
          <h3 style={{ marginBottom: 4 }}>Password reset</h3>
          <p className="modal-sub">Your password has been changed. Sign in with your new password.</p>
          <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={backToLogin}>Back to sign in</button>
        </div>
      )}
    </div>
  );
}

// Keeps every list page's data fresh without a full reload, but never fights the user mid-task:
// it only fires once the user has gone quiet for a while, and skips entirely while the tab is in
// the background. It also catches up immediately when the user comes back to a tab that's been
// hidden long enough for its data to be stale, matching how most SPAs refetch-on-focus.
// A full refresh() is a burst of ~25 parallel requests (one per data domain) — at a 2-minute
// interval, every idle open tab company-wide was repeating that burst 30x/hour on top of the
// backend's own polling, and was a real contributor to exhausting the MySQL account's
// max_connections_per_hour cap (see server.js). 15 minutes keeps data reasonably fresh without
// that load.
const AUTO_REFRESH_IDLE_MS = 60_000;
const AUTO_REFRESH_INTERVAL_MS = 900_000;
function useAutoRefresh(runRefresh, enabled) {
  const lastActivityRef = useRef(Date.now());
  const lastRefreshRef = useRef(Date.now());

  useEffect(() => {
    if (!enabled) return;
    const markActive = () => { lastActivityRef.current = Date.now(); };
    const activityEvents = ["mousemove", "mousedown", "keydown", "touchstart", "wheel"];
    activityEvents.forEach(ev => window.addEventListener(ev, markActive, { passive: true }));

    const tick = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      const idleFor = now - lastActivityRef.current;
      const sinceRefresh = now - lastRefreshRef.current;
      if (idleFor >= AUTO_REFRESH_IDLE_MS && sinceRefresh >= AUTO_REFRESH_INTERVAL_MS) {
        lastRefreshRef.current = now;
        runRefresh();
      }
    };
    const timer = setInterval(tick, 15_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRefreshRef.current >= AUTO_REFRESH_INTERVAL_MS) {
        lastActivityRef.current = Date.now();
        lastRefreshRef.current = Date.now();
        runRefresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      activityEvents.forEach(ev => window.removeEventListener(ev, markActive));
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [runRefresh, enabled]);
}

/* ---------------------------------------------------------------------- */
/* MAIN APP                                                                */
/* ---------------------------------------------------------------------- */

export default function App() {
  // The app's one unauthenticated route — a client filling in their Onboarding Form via a shared
  // link never sees the login screen or the CRM shell at all. Checked before anything else in this
  // component (no token verification, no data fetch) since this path has no session to check.
  const publicOnboardingToken = window.location.pathname.match(/^\/onboarding\/([^/]+)\/?$/)?.[1];
  if (publicOnboardingToken) return <PublicOnboardingPage token={publicOnboardingToken} />;
  const publicEmployeeInviteToken = window.location.pathname.match(/^\/employee-invite\/([^/]+)\/?$/)?.[1];
  if (publicEmployeeInviteToken) return <PublicEmployeeOnboardingPage token={publicEmployeeInviteToken} />;

  const [currentUser, setCurrentUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeRole, setActiveRole] = useState(null);
  // Applied to <html> (not a prop threaded through every screen) since Login, LoadingScreen and
  // the main shell each render their own independent .agw root — see the CSS block's dark-theme
  // comment for why. Persisted so it survives a reload/reinstall as a PWA.
  const [theme, setTheme] = useState(() => localStorage.getItem("agw_theme") || "light");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("agw_theme", theme);
  }, [theme]);
  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  // Opt-in "glass" look — a separate, per-browser preference from light/dark above. Every page
  // opts in via the "theme-glass-page" class on its own root, and the shared sidebar/topbar
  // chrome via "theme-glass" on .agw-shell; see the CSS block for both. Classic stays the
  // default everywhere until this is turned on.
  const [glassTheme, setGlassTheme] = useState(() => {
    try { return localStorage.getItem("agw_dash_theme") === "glass"; } catch { return false; }
  });
  const toggleGlassTheme = () => setGlassTheme((g) => {
    const next = !g;
    try { localStorage.setItem("agw_dash_theme", next ? "glass" : "classic"); } catch { /* storage unavailable: choice just won't persist */ }
    return next;
  });

  // Browsers change a focused <input type=number>'s value on mouse-wheel scroll by default — no
  // opt-out attribute exists, so anyone scrolling the page while the cursor happens to be over a
  // Qty/Rate/Fee field silently mutates it. Blurring on wheel is the standard workaround; typing
  // is completely unaffected.
  useEffect(() => {
    const onWheel = (e) => { if (document.activeElement?.tagName === "INPUT" && document.activeElement.type === "number") document.activeElement.blur(); };
    document.addEventListener("wheel", onWheel, { passive: true });
    return () => document.removeEventListener("wheel", onWheel);
  }, []);

  // Clicking into a number field that's sitting at its default 0 (Professional Fee, Rate, Qty, ...)
  // used to just place the cursor next to that "0" — typing "77" then landed as "077" instead of
  // replacing it. Selecting the existing text on focus means the first keystroke always overwrites
  // it cleanly, same as clicking into any amount field that already has a value. The select() has
  // to happen on a deferred tick (not synchronously in the focusin handler) — a mouse click's own
  // focus fires on mousedown, and the browser's mouseup right after collapses whatever selection
  // was made back down to a plain caret at the click position, silently undoing it. Deferring with
  // setTimeout(0) runs the select() after that mouseup has already happened, so it sticks.
  useEffect(() => {
    const onFocusIn = (e) => {
      if (e.target?.tagName === "INPUT" && e.target.type === "number") {
        const el = e.target;
        setTimeout(() => { if (document.activeElement === el) el.select(); }, 0);
      }
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);

  // A multi-role user's "Acting as" choice used to reset to roles[0] on every login — someone
  // whose roles array happens to list admin/hr/accounts before their actual day-to-day role (e.g.
  // an Operations Team Member also tagged Admin Executive) landed on the full unfiltered company
  // view every single session, with no obvious hint to switch, making their own assigned work look
  // like it wasn't there at all. Remembering their last pick per-user fixes that permanently.
  const activeRoleKey = (uid) => `agw_active_role_${uid}`;
  const pickActiveRole = (user) => {
    const saved = localStorage.getItem(activeRoleKey(user.id));
    return saved && user.roles.includes(saved) ? saved : user.roles[0];
  };
  const changeActiveRole = (r) => {
    setActiveRole(r);
    if (currentUser?.id) localStorage.setItem(activeRoleKey(currentUser.id), r);
  };

  // Face ID / fingerprint app lock (mobile/tablet only) — re-gates an already-valid session on
  // each fresh load/reopen; see faceLock.js for why this stays entirely client-side. `locked`
  // blocks the whole app behind FaceLockScreen until verifyFaceLock() succeeds; `faceLockPrompt`
  // is the one-time "want to turn this on?" offer, shown after a token check or a fresh login
  // succeeds, only on mobile/tablet, only when the device actually has a platform authenticator,
  // and only if the user hasn't already enabled it or dismissed the offer before.
  const [locked, setLocked] = useState(false);
  const [faceLockPrompt, setFaceLockPrompt] = useState(false);
  const [faceLockBusy, setFaceLockBusy] = useState(false);
  const [faceLockError, setFaceLockError] = useState("");
  const maybeOfferFaceLock = async (user) => {
    if (!isMobileOrTablet() || isFaceLockEnabled(user.id) || faceLockPromptDismissed(user.id)) return;
    if (await isBiometricAvailable()) setFaceLockPrompt(true);
  };
  const confirmEnableFaceLock = async () => {
    setFaceLockBusy(true); setFaceLockError("");
    try {
      await enableFaceLock(currentUser.id, currentUser.name);
      setFaceLockPrompt(false);
    } catch (err) {
      setFaceLockError(err?.message || "Couldn't set up Face ID / fingerprint unlock on this device.");
    } finally {
      setFaceLockBusy(false);
    }
  };
  const declineFaceLockPrompt = () => { dismissFaceLockPrompt(currentUser.id); setFaceLockPrompt(false); };

  // The on/off switch itself lives in the sidebar's userbox (and its mobile "More sheet" twin)
  // rather than the admin-only Settings page, so every role — not just admin/super_admin, who
  // are the only roles with a Settings nav item at all — has somewhere to turn this on, check its
  // state, or turn it back off, regardless of whether they ever saw (or dismissed) the one-time
  // prompt above.
  const [faceLockOn, setFaceLockOn] = useState(false);
  useEffect(() => { if (currentUser) setFaceLockOn(isFaceLockEnabled(currentUser.id)); }, [currentUser]);
  const [faceLockToggleBusy, setFaceLockToggleBusy] = useState(false);
  const [faceLockToggleError, setFaceLockToggleError] = useState("");
  const toggleFaceLockDevice = async () => {
    setFaceLockToggleError("");
    if (faceLockOn) { disableFaceLock(currentUser.id); setFaceLockOn(false); return; }
    setFaceLockToggleBusy(true);
    try {
      await enableFaceLock(currentUser.id, currentUser.name);
      setFaceLockOn(true);
    } catch (err) {
      setFaceLockToggleError(err?.message || "Couldn't set up Face ID / fingerprint unlock on this device.");
    } finally {
      setFaceLockToggleBusy(false);
    }
  };

  // On load, if a token is already stored, verify it's still valid before showing the app.
  const [sessionExpired, setSessionExpired] = useState(false);
  useEffect(() => {
    if (!getToken()) { setAuthChecked(true); return; }
    api.auth.me().then((me) => {
      setCurrentUser(me);
      setActiveRole(pickActiveRole(me));
      if (isMobileOrTablet() && isFaceLockEnabled(me.id)) setLocked(true);
      else maybeOfferFaceLock(me);
    }).catch((err) => {
      setToken(null);
      if (err instanceof ApiError && err.status === 401) setSessionExpired(true);
    }).finally(() => setAuthChecked(true));
  }, []);

  // Fired by api.js whenever any request comes back 401 with a token already attached — the
  // token expired (or was invalidated) mid-session, not just this one action failing. Drop the
  // stale session and send the user back to Login with a plain explanation, instead of leaving
  // whichever screen they were on to show that request's own generic error.
  useEffect(() => {
    const onSessionExpired = () => {
      clearAllTokens();
      setCurrentUser(null);
      setLocked(false);
      setFaceLockPrompt(false);
      setSessionExpired(true);
    };
    window.addEventListener("agw:session-expired", onSessionExpired);
    return () => window.removeEventListener("agw:session-expired", onSessionExpired);
  }, []);

  const handleLogin = (user) => { setSessionExpired(false); setCurrentUser(user); setActiveRole(pickActiveRole(user)); maybeOfferFaceLock(user); };
  // Fired (and awaited, so it still carries the still-valid token) before clearing it — records
  // the sign-out in the audit log. A failed call shouldn't block the user from actually logging
  // out, so the client-side cleanup always runs regardless.
  const handleLogout = () => { api.auth.logout().catch(() => {}).finally(() => { clearAllTokens(); setCurrentUser(null); setLocked(false); setFaceLockPrompt(false); }); };

  // Real impersonation (not a cosmetic relabel) — the admin gets an actual token for the target
  // user, so the whole app (nav, data, every permission check) reflects exactly what that user's
  // role allows. A full reload re-runs the /auth/me + data-fetch cycle cleanly under the new token.
  const startViewAs = async (targetUserId) => {
    if (!targetUserId) return;
    try {
      const { token } = await api.auth.impersonate(targetUserId);
      beginImpersonation(token);
      window.location.reload();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Couldn't switch — please try again.");
    }
  };
  const returnToMyAccount = () => { endImpersonation(); window.location.reload(); };

  const { state, dispatch, loading: dataLoading, refresh } = useApiStore(!!currentUser);
  const [page, setPage] = useState("dashboard");
  const [showMore, setShowMore] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Smart Slide is an external tool, not an app page — clicking it opens a small modal with the
  // links instead of navigating (so it never becomes the "current page" or has its own route).
  const [showSmartSlideModal, setShowSmartSlideModal] = useState(false);
  const openNavItem = (key) => key === "smartSlide" ? setShowSmartSlideModal(true) : setPage(key);

  // Manual + idle-triggered refresh share this one path so every list page (all fed from the
  // same client-side `state`) gets fresh data without a full page reload.
  const [refreshing, setRefreshing] = useState(false);
  const runRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  }, [refresh]);
  useAutoRefresh(runRefresh, !!currentUser);
  // Set when "View quotation" is clicked from Deals, so QuotationsPage can highlight and
  // scroll to that specific row instead of leaving the user to hunt for it in the full list.
  const [highlightQuotationId, setHighlightQuotationId] = useState(null);
  // Clicking a customer name anywhere (a quotation's header, an invoice, a deal, ...) jumps
  // straight to that customer's own detail view on the Customers page — never another modal
  // stacked on top of whatever's already open. See onViewCustomer below and CustomersPage's own
  // highlightId handling, which switches it from a list into that one customer's detail in place.
  const [highlightCustomerId, setHighlightCustomerId] = useState(null);
  // True only right after Build quotation creates a new one — makes QuotationsPage open it
  // straight into the PDF preview tab instead of just scrolling the row into view (see
  // viewQuotationFor vs. the QuoteBuilderModal onCreated callback below, in DealsPage).
  const [autoOpenQuotationPdf, setAutoOpenQuotationPdf] = useState(false);
  // Same pattern for the rest of the pipeline — set right after the record is created, so
  // jumping to its page always lands on and highlights the one just created instead of leaving
  // the user to hunt for it in a long list.
  const [highlightSalesOrderId, setHighlightSalesOrderId] = useState(null);
  const [highlightInvoiceId, setHighlightInvoiceId] = useState(null);
  const [highlightJobCardId, setHighlightJobCardId] = useState(null);
  // Set right before navigating from the Dashboard's expiry watchlist "View all customers" —
  // Customers & KYC picks this up once and applies it as its own Expiry filter, so that click
  // actually lands on the filtered list instead of the full unfiltered one.
  const [customersExpiryFilterRequest, setCustomersExpiryFilterRequest] = useState(null);

  // Desktop/mobile OS notifications for anything new in this user's own notification feed (job
  // card awaiting approval, lead assigned, ...), on top of the in-app bell. Combined with the 45s
  // poll in useApiStore, this is what makes the bell (and this) live instead of only updating after
  // this tab's own next action. Requires the user to have granted permission (see NotificationsPage).
  const notifiedIds = useRef(new Set());
  const notifSeeded = useRef(false);
  useEffect(() => {
    if (!currentUser) return;
    const myRole = activeRole || currentUser.roles[0];
    const myId = currentUser.id;
    const mine = state.notifications.filter(n => n.audience.includes(myRole) || n.audience.includes(myId));
    if (!notifSeeded.current) {
      // First time this session we see the list — mark everything already there as "seen" so
      // reloading doesn't re-fire a toast for every notification that already existed.
      mine.forEach(n => notifiedIds.current.add(n.id));
      notifSeeded.current = true;
      return;
    }
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    mine.filter(n => !n.read && !notifiedIds.current.has(n.id)).forEach(n => {
      notifiedIds.current.add(n.id);
      try { new Notification(n.title || "Address Gateway CRM", { body: n.body || "", icon: "/icon-192.png" }); } catch {}
    });
  }, [state.notifications, currentUser, activeRole]);

  if (!authChecked) return <LoadingScreen />;
  if (!currentUser) return <Login onLogin={handleLogin} sessionExpired={sessionExpired} />;
  if (locked) return <FaceLockScreen user={currentUser} onUnlock={() => setLocked(false)} onLogout={handleLogout} />;
  if (dataLoading) return <LoadingScreen />;

  const viewingUser = state.employees.find(e => e.id === currentUser.id) || currentUser;
  const role = (viewingUser.roles || currentUser.roles).includes(activeRole) ? activeRole : (viewingUser.roles || currentUser.roles)[0];
  const userId = currentUser.id;

  // The server already scopes state.notifications to this account's full role set (see GET
  // /notifications) — re-filtering by just the single "Acting as" role here would silently hide
  // a multi-role user's own notifications addressed to a role they hold but aren't currently
  // acting as, so this has to check every role they hold, not just the active one.
  const myRoles = viewingUser.roles || currentUser.roles;
  const myNotifs = state.notifications.filter(n => n.audience.some(a => myRoles.includes(a)) || n.audience.includes(userId));
  const unreadCount = myNotifs.filter(n => !n.read).length;

  // Job Cards needing this viewer's attention — mirrors the notifications badge.
  const jobsBadgeCount = ADMIN_LIKE.includes(role)
    ? state.jobCards.filter(j => j.status === "Pending Approval" || j.status === "Created").length
    : role === "accounts" ? state.jobCards.filter(j => j.status === "Pending Approval").length
    : role === "ops_manager" || role === "pro_head" ? state.jobCards.filter(j => j.status === "Created").length
    : role === "ops_member" || role === "pro" ? state.jobCards.filter(j => j.status === "Assigned" && j.assignees.includes(userId)).length
    : 0;
  // Tasks needing this viewer's attention — mirrors the Job Cards badge above. Managers/admin see
  // tasks awaiting their approval decision; everyone else sees tasks newly assigned to them that
  // still need accepting. state.tasks is already scoped server-side (own tasks unless admin-tier),
  // so this never counts someone else's activity.
  const tasksBadgeCount = ADMIN_LIKE.includes(role) || ["sales_manager","ops_manager","hr","pro_head"].includes(role)
    ? state.tasks.filter(t => t.status === "Pending Approval").length
    : state.tasks.filter(t => t.status === "Assigned" && t.assignedTo === userId).length;
  const navBadge = (key) => key === "notifications" ? unreadCount : key === "jobs" ? jobsBadgeCount : key === "tasks" ? tasksBadgeCount : 0;

  // "all" modules (Dashboard, Tasks, Incentives, HR, Attendance, Knowledge Base, Reports,
  // Notifications) stay universally visible — that's a deliberate "every employee sees this"
  // choice, not something that needs per-user granting. Everything else is gated by the explicit
  // Module Access grid (Users & Roles > Module Access) instead of role-array matching — a
  // multi-role user's visible nav no longer depends on reasoning through which of their roles
  // happens to be listed on which item, or which one they're currently "Acting as". Admin-tier
  // always sees everything, matching the backend's requireModuleView bypass.
  const visibleNav = NAV.map(g => ({ ...g, items: g.items.filter(i =>
    i.roles === "all" || ADMIN_LIKE.includes(role) || state.myModulePermissions[i.moduleKey || i.key]?.canView
  ) })).filter(g => g.items.length);

  // Bottom tab bar (mobile only): Dashboard + up to 2 role-relevant items + Notifications + More.
  const flatNav = visibleNav.flatMap(g => g.items);
  const bottomExtra = flatNav.filter(i => i.key !== "dashboard" && i.key !== "notifications").slice(0, 2);

  // Jumps to a quotation on the Quotations page and, when openPdf is set, opens it straight up
  // instead of just scrolling to it — passed to every screen that can create a quotation (Deals,
  // Leads, a Customer's own "Create quotation") so a freshly built one is never left to be found
  // by hand. Previously only Deals had this wired up.
  const onViewQuotation = (id, openPdf) => { setHighlightQuotationId(id); setAutoOpenQuotationPdf(!!openPdf); };
  // Navigates straight to a customer's own detail view (replacing the Customers list in place,
  // not a modal) — unlike onViewQuotation above, this always switches pages itself, since there's
  // no case where you'd want a customer highlighted but still looking at something else.
  const onViewCustomer = (id) => { setHighlightCustomerId(id); setPage("customersAll"); };

  const ctx = { state, dispatch, role, userId, unreadCount, glassTheme, onViewCustomer };

  const titles = {
    dashboard: ["Dashboard", "Company-wide snapshot"],
    leads: ["Leads", "Every enquiry, from first contact to qualification"],
    deals: ["Deals", "Open opportunities across the sales pipeline"],
    quotations: ["Quotations", "Draft, price, discount and send client quotations"],
    quotationTemplates: ["Quotation Templates", "A reusable starting point for each service — refine anytime"],
    activityFinder: ["Activity Finder", "Find business activity codes for a client's company formation"],
    customersAddressGateway: ["Customer & KYC — Address Gateway", "Client records, employee documents, and expiry status"],
    customersOthers: ["Customer & KYC — Others", "Client records, employee documents, and expiry status"],
    customersAll: ["Customer & KYC — All Customers", "Client records, employee documents, and expiry status"],
    onboardingTemplates: ["Onboarding", "Blank Data Collection Forms — print and fill before a prospect is even a customer record"],
    dataManager: ["Data Manager", "Collect, clean, assign and track outreach data — separate from CRM Leads"],
    subscriptions: ["Subscriptions", "Growth Partner Program packages and customer subscription tracking"],
    orders: ["Sales Orders", "Confirmed orders converted from approved quotations"],
    invoices: ["Invoices", "Billing, payments and outstanding balances"],
    companyFinance: ["Company Finance", "Cheques (in and out) and company software subscription expenses"],
    bankAccountDetails: ["Bank Account Details", "Reference only — the company's own bank accounts for customer payments"],
    tenants: ["Tenant Management", "Office rooms rented out to third parties — rent ledger, payments, statements"],
    jobs: ["Job Cards", "Operations board — assignment through completion"],
    tasks: ["Tasks", "Assign, track and approve employee tasks through to completion"],
    incentives: ["Incentives", "Sales incentives earned on Professional Fee collections, verified and paid out per salesperson"],
    hr: ["HR", "Employee records and document expiry"],
    attendance: ["Attendance", "Sign in/out, monthly hours, late arrivals and early departures"],
    leadAssignment: ["Lead Assignment Manager", "Assign leads and monitor the first-follow-up SLA"],
    knowledgeBase: ["Knowledge Base", "How to use SMART CRM — guides and workflow reference"],
    employeeOnboarding: ["Employee Onboarding", "Digital Employee Details Form — fill in, submit, approve, then print and sign"],
    recruitment: ["Recruitment", "Candidate pipeline — Name, position and contact details through to Hired"],
    users: ["Users & Roles", "Manage platform access"],
    templates: ["Checklist Templates", "Configure the job checklist for each service"],
    emailTemplates: ["Email Templates", "Edit the subject/body every automated and staff-composed email uses"],
    reports: ["Reports", "Business volume, collections, customers, incentives and operations — all Professional Fee based"],
    notifications: ["Notifications", "Everything the platform has flagged for you"],
    settings: ["Settings", "Platform-wide configuration"],
  };

  return (
    <div className={`agw ${glassTheme ? "theme-glass" : ""}`} style={{ height: "100%" }}>
      <style>{CSS}</style>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />

      {faceLockPrompt && (
        <Modal title="Enable Face ID / fingerprint unlock?" sub="Skip typing your password on this device next time — just Face ID or your fingerprint." onClose={declineFaceLockPrompt}>
          {faceLockError && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:0 }}>{faceLockError}</div>}
          <div style={{ display:"flex", gap:8, marginTop: faceLockError ? 10 : 0 }}>
            <button type="button" className="btn btn-ghost" style={{ flex:1, justifyContent:"center" }} onClick={declineFaceLockPrompt}>Not now</button>
            <button type="button" className="btn btn-primary" style={{ flex:1, justifyContent:"center" }} disabled={faceLockBusy} onClick={confirmEnableFaceLock}>
              {faceLockBusy ? "Setting up…" : "Enable"}
            </button>
          </div>
          <p className="modal-sub" style={{ marginTop:12, marginBottom:0 }}>You can turn this off anytime in Settings.</p>
        </Modal>
      )}

      <div className={`agw-shell ${glassTheme ? "theme-glass" : ""}`}>
        <aside className={`agw-sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
          <button className="agw-collapse-btn" onClick={() => setSidebarCollapsed(v => !v)} title={sidebarCollapsed ? "Expand menu" : "Collapse menu"}>
            {sidebarCollapsed ? <ChevronsRight size={14}/> : <ChevronsLeft size={14}/>}
          </button>
          <div className="agw-brand">
            {sidebarCollapsed ? (
              <div style={{ width:34, height:34, borderRadius:"50%", border:"1.5px solid var(--gold)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                <span className="disp" style={{ fontSize:13, fontWeight:500, color:"var(--gold)" }}>AG</span>
              </div>
            ) : glassTheme ? (
              // Matches the glass prototype: Smart CRM is the sidebar's own brand. The navy
              // variant reads on the light glass panel; dark mode turns that panel dark again,
              // so it switches back to the original white logo file there.
              <img src={theme === "dark" ? "/logo-smart-crm.png" : "/logo-smart-crm-dark.png"} alt="Smart CRM" style={{ display: "block", height: 40, width: "auto" }} />
            ) : (
              <>
                <div className="agw-brand-wordmark"><BrandLogo scale={0.92} onDark /></div>
                <img src="/logo-smart-crm.png" alt="Smart CRM" className="agw-brand-sub" style={{ display: "block", height: 40, width: "auto" }} />
              </>
            )}
          </div>
          <nav className="agw-nav">
            {visibleNav.map(g => (
              <div key={g.group || g.items[0].key}>
                {g.group && <div className="agw-nav-group">{g.group}</div>}
                {g.items.map(item => (
                  <button key={item.key} className={`agw-nav-item ${page === item.key ? "active" : ""}`} onClick={() => openNavItem(item.key)} title={sidebarCollapsed ? item.label : undefined}>
                    <item.icon size={16} />
                    <span className="agw-nav-label">{item.label}</span>
                    {navBadge(item.key) > 0 && <span className="agw-nav-badge">{navBadge(item.key)}</span>}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          {glassTheme && !sidebarCollapsed && (
            <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:6, padding:"14px 12px" }}>
              <span style={{ fontSize:9.5, color:"var(--sidebar-text-dim)", letterSpacing:".06em", textTransform:"uppercase" }}>Powered by</span>
              <img src="/logo-address-gateway.png" alt="Address Gateway Business Services" style={{ height:18, width:"auto", display:"block" }} />
            </div>
          )}
          {sidebarCollapsed ? (
            <div className="agw-userbox">
              <button onClick={() => setSidebarCollapsed(false)} title={`Logged in as ${currentUser.name} — click to expand`}
                style={{ width:30, height:30, borderRadius:"50%", background:"var(--brand)", color:"#fff", border:"none",
                  fontSize:11.5, fontWeight:600, display:"flex", alignItems:"center", justifyContent:"center" }}>
                {currentUser.initials}
              </button>
            </div>
          ) : (
            <div className="agw-userbox">
              {currentUser.roles.length > 1 && (
                <>
                  <label>Acting as</label>
                  <select value={role} onChange={e => changeActiveRole(e.target.value)}>
                    {currentUser.roles.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                </>
              )}
              {(isImpersonating() || ADMIN_LIKE.includes(role)) && (
                <>
                  <label style={{ marginTop: 10 }}>{isImpersonating() ? "Viewing as" : "View as (testing)"}</label>
                  <select value={isImpersonating() ? userId : ""} onChange={e => startViewAs(e.target.value)}>
                    {!isImpersonating() && <option value="">Select a user…</option>}
                    {state.employees.filter(e => e.active !== false).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                </>
              )}
              {isImpersonating() && (
                <button className="btn btn-sm" style={{ width: "100%", marginTop: 8, justifyContent: "center" }} onClick={returnToMyAccount}>Return to my account</button>
              )}
              {isMobileOrTablet() && (
                <>
                  <button type="button" className="btn btn-sm" disabled={faceLockToggleBusy}
                    style={{ width: "100%", marginTop: 10, justifyContent: "center" }} onClick={toggleFaceLockDevice}>
                    <Fingerprint size={13} style={{ marginRight: 6 }} />
                    {faceLockToggleBusy ? "Setting up…" : faceLockOn ? "Turn off Face ID unlock" : "Turn on Face ID unlock"}
                  </button>
                  {faceLockToggleError && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:8 }}>{faceLockToggleError}</div>}
                </>
              )}
              <button className="btn btn-sm" style={{ width: "100%", marginTop: 10, justifyContent: "center" }} onClick={handleLogout}>Log out</button>
            </div>
          )}
        </aside>

        <main className="agw-main">
          <div className="agw-topbar">
            <div>
              <h1 className="disp">{titles[page][0]}</h1>
              <div className="agw-topbar-sub">{titles[page][1]}</div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <button className="theme-toggle" onClick={runRefresh} disabled={refreshing} title="Refresh data">
                <RefreshCw size={16} className={refreshing ? "agw-spin" : ""} />
              </button>
              <button className="theme-toggle" onClick={toggleTheme} title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>
                {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              <button className={`theme-toggle ${glassTheme ? "active" : ""}`} onClick={toggleGlassTheme}
                title={glassTheme ? "Switch back to the classic look" : "Try the new glass look — just for you, switch back anytime"}>
                <Sparkles size={16} />
              </button>
              <button className="agw-bell" onClick={() => setPage("notifications")}>
                <Bell size={17} />
                {unreadCount > 0 && <span className="dot" />}
              </button>
              <div style={{ display:"flex", alignItems:"center", gap:9, paddingLeft:14, borderLeft:"1px solid var(--topbar-divider)" }}>
                {viewingUser.photoUrl ? (
                  <img src={viewingUser.photoUrl} alt={viewingUser.name} style={{ width:34, height:34, borderRadius:"50%", objectFit:"cover", flexShrink:0 }} />
                ) : (
                  <div style={{ width:34, height:34, borderRadius:"50%", background:"var(--topbar-avatar-bg)", color:"var(--topbar-ink)",
                    display:"flex", alignItems:"center", justifyContent:"center", fontSize:12.5, fontWeight:600, flexShrink:0 }}>
                    {viewingUser.initials}
                  </div>
                )}
                <div className="agw-profile-name" style={{ lineHeight:1.25, whiteSpace:"nowrap" }}>
                  <div style={{ fontSize:13, fontWeight:600, color:"var(--topbar-ink)" }}>{viewingUser.name}</div>
                  <div style={{ fontSize:11, color:"var(--topbar-ink-dim)" }}>{viewingUser.designation}</div>
                </div>
              </div>
            </div>
          </div>
          <div className="agw-content">
            {page === "dashboard" && <Dashboard {...ctx} setPage={setPage} onOpenExpiredCustomers={()=>setCustomersExpiryFilterRequest("expired")} onViewQuotation={onViewQuotation} />}
            {page === "leads" && <LeadsPage {...ctx} setPage={setPage} onViewQuotation={onViewQuotation} />}
            {page === "deals" && <DealsPage {...ctx} setPage={setPage} onViewQuotation={onViewQuotation} />}
            {page === "quotations" && <QuotationsPage {...ctx} highlightId={highlightQuotationId} autoOpenPdf={autoOpenQuotationPdf} onHighlightHandled={()=>{ setHighlightQuotationId(null); setAutoOpenQuotationPdf(false); }}
              setPage={setPage} onViewQuotation={onViewQuotation} onSalesOrderCreated={setHighlightSalesOrderId} />}
            {page === "quotationTemplates" && <QuotationTemplatesPage {...ctx} />}
            {page === "customersAddressGateway" && <CustomersPage {...ctx} setPage={setPage} onViewQuotation={onViewQuotation} initialCategoryFilter="Address Gateway Customers" expiryFilterRequest={customersExpiryFilterRequest} onExpiryFilterRequestHandled={()=>setCustomersExpiryFilterRequest(null)} />}
            {page === "customersOthers" && <CustomersPage {...ctx} setPage={setPage} onViewQuotation={onViewQuotation} initialCategoryFilter="Others" expiryFilterRequest={customersExpiryFilterRequest} onExpiryFilterRequestHandled={()=>setCustomersExpiryFilterRequest(null)} />}
            {page === "customersAll" && <CustomersPage {...ctx} setPage={setPage} onViewQuotation={onViewQuotation} initialCategoryFilter="" expiryFilterRequest={customersExpiryFilterRequest} onExpiryFilterRequestHandled={()=>setCustomersExpiryFilterRequest(null)}
              highlightId={highlightCustomerId} onHighlightHandled={()=>setHighlightCustomerId(null)} />}
            {page === "onboardingTemplates" && <OnboardingTemplatesPage glassTheme={glassTheme} />}
            {page === "dataManager" && <DataManagerPage {...ctx} />}
            {page === "subscriptions" && <SubscriptionsPage {...ctx} />}
            {page === "orders" && <OrdersPage {...ctx} setPage={setPage} highlightId={highlightSalesOrderId} onHighlightHandled={()=>setHighlightSalesOrderId(null)}
              onInvoiceCreated={setHighlightInvoiceId} />}
            {page === "invoices" && <InvoicesPage {...ctx} setPage={setPage} highlightId={highlightInvoiceId} onHighlightHandled={()=>setHighlightInvoiceId(null)}
              onJobCardTarget={setHighlightJobCardId} />}
            {page === "companyFinance" && <CompanyFinancePage {...ctx} />}
            {page === "bankAccountDetails" && <BankAccountDetailsPage glassTheme={glassTheme} />}
            {page === "tenants" && <TenantManagementPage {...ctx} />}
            {page === "jobs" && <JobsPage {...ctx} highlightId={highlightJobCardId} onHighlightHandled={()=>setHighlightJobCardId(null)} />}
            {page === "tasks" && <TasksPage {...ctx} />}
            {page === "incentives" && <IncentivesPage {...ctx} />}
            {page === "hr" && <HrPage {...ctx} />}
            {page === "attendance" && <AttendancePage {...ctx} />}
            {page === "leadAssignment" && <LeadAssignmentManagerPage {...ctx} />}
            {page === "knowledgeBase" && <KnowledgeBasePage glassTheme={glassTheme} />}
            {page === "employeeOnboarding" && <EmployeeOnboardingNavPage {...ctx} />}
            {page === "recruitment" && <RecruitmentPage {...ctx} />}
            {page === "activityFinder" && <ActivityFinderPage glassTheme={glassTheme} />}
            {page === "users" && <UsersPage {...ctx} />}
            {page === "templates" && <TemplatesPage {...ctx} />}
            {page === "emailTemplates" && <EmailTemplatesPage {...ctx} />}
            {page === "reports" && <ReportsPage {...ctx} />}
            {page === "notifications" && <NotificationsPage {...ctx} myNotifs={myNotifs} />}
            {page === "settings" && <SettingsPage {...ctx} setPage={setPage} />}
          </div>
        </main>
      </div>
      <TableScrollHint />

      <nav className={`agw-bottom-nav ${glassTheme ? "theme-glass" : ""}`}>
        <button className={`agw-bottom-item ${page==="dashboard"?"active":""}`} onClick={()=>setPage("dashboard")}>
          <LayoutDashboard size={20}/><span>Home</span>
        </button>
        {bottomExtra.map(item => (
          <button key={item.key} className={`agw-bottom-item ${page===item.key?"active":""}`} onClick={()=>openNavItem(item.key)}>
            <item.icon size={20}/><span>{item.label}</span>
          </button>
        ))}
        <button className={`agw-bottom-item ${page==="notifications"?"active":""}`} onClick={()=>setPage("notifications")}>
          <Bell size={20}/>{unreadCount > 0 && <span className="dot" />}<span>Alerts</span>
        </button>
        <button className={`agw-bottom-item ${showMore?"active":""}`} onClick={()=>setShowMore(true)}>
          <MoreHorizontal size={20}/><span>More</span>
        </button>
      </nav>

      {showMore && (
        <div className="agw-more-sheet">
          <div className="agw-more-backdrop" onClick={()=>setShowMore(false)} />
          <div className="agw-more-panel">
            <div className="agw-more-handle" />
            <div style={{ padding: "0 12px 14px" }}>
              {glassTheme
                ? <img src={theme === "dark" ? "/logo-smart-crm.png" : "/logo-smart-crm-dark.png"} alt="Smart CRM" style={{ display: "block", height: 34, width: "auto" }} />
                : <BrandLogo scale={0.85} onDark />}
            </div>
            <nav className="agw-nav" style={{ padding: "0 8px", overflow: "visible" }}>
              {visibleNav.map(g => (
                <div key={g.group || g.items[0].key}>
                  {g.group && <div className="agw-nav-group">{g.group}</div>}
                  {g.items.map(item => (
                    <button key={item.key} className={`agw-nav-item ${page === item.key ? "active" : ""}`} onClick={() => { openNavItem(item.key); setShowMore(false); }}>
                      <item.icon size={16} />
                      {item.label}
                      {navBadge(item.key) > 0 && <span className="agw-nav-badge">{navBadge(item.key)}</span>}
                    </button>
                  ))}
                </div>
              ))}
            </nav>
            {glassTheme && (
              <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:6, padding:"14px 12px 0" }}>
                <span style={{ fontSize:9.5, color:"var(--sidebar-text-dim)", letterSpacing:".06em", textTransform:"uppercase" }}>Powered by</span>
                <img src="/logo-address-gateway.png" alt="Address Gateway Business Services" style={{ height:18, width:"auto", display:"block" }} />
              </div>
            )}
            <div className="agw-userbox" style={{ marginTop: 8 }}>
              {currentUser.roles.length > 1 && (
                <>
                  <label>Acting as</label>
                  <select value={role} onChange={e => changeActiveRole(e.target.value)}>
                    {currentUser.roles.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                </>
              )}
              {(isImpersonating() || ADMIN_LIKE.includes(role)) && (
                <>
                  <label style={{ marginTop: 10 }}>{isImpersonating() ? "Viewing as" : "View as (testing)"}</label>
                  <select value={isImpersonating() ? userId : ""} onChange={e => startViewAs(e.target.value)}>
                    {!isImpersonating() && <option value="">Select a user…</option>}
                    {state.employees.filter(e => e.active !== false).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                </>
              )}
              {isImpersonating() && (
                <button className="btn btn-sm" style={{ width: "100%", marginTop: 8, justifyContent: "center" }} onClick={returnToMyAccount}>Return to my account</button>
              )}
              {isMobileOrTablet() && (
                <>
                  <button type="button" className="btn btn-sm" disabled={faceLockToggleBusy}
                    style={{ width: "100%", marginTop: 10, justifyContent: "center" }} onClick={toggleFaceLockDevice}>
                    <Fingerprint size={13} style={{ marginRight: 6 }} />
                    {faceLockToggleBusy ? "Setting up…" : faceLockOn ? "Turn off Face ID unlock" : "Turn on Face ID unlock"}
                  </button>
                  {faceLockToggleError && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:8 }}>{faceLockToggleError}</div>}
                </>
              )}
              <button className="btn btn-sm" style={{ width: "100%", marginTop: 10, justifyContent: "center" }} onClick={() => { handleLogout(); setShowMore(false); }}>Log out</button>
            </div>
          </div>
        </div>
      )}
      {showSmartSlideModal && <SmartSlideModal onClose={()=>setShowSmartSlideModal(false)} />}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* DASHBOARD                                                               */
/* ---------------------------------------------------------------------- */

function Dashboard({ state, dispatch, role, userId, setPage, onOpenExpiredCustomers, onViewQuotation, onViewCustomer, glassTheme }) {
  // This user's own Google Drive folder (set on their HR Profile) — moved here from the sidebar
  // so it sits next to the attendance sign-in button instead of taking up permanent sidebar space.
  const myCloudLink = state.employees.find(e => e.id === userId)?.cloudLink;
  const { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range } = usePeriod("month");
  const showPeriod = role !== "ops_manager" && role !== "ops_member" && role !== "hr" && role !== "pro_head" && role !== "pro";

  const openLeads = state.leads.filter(l => !["Unqualified"].includes(l.status)).length;
  const pipelineValue = state.deals.filter(d => d.stage !== "Lost").reduce((a,d) => a + d.value, 0);
  // Pending collection only ever counts the Professional Fee portion of an invoice — Government
  // Fee is a pass-through the client owes regardless, never Address Gateway's own money to collect.
  const outstanding = state.invoices.reduce((a,inv) => a + Math.max(0, inv.professionalFeeAmount - paidTowardProfessionalFee(inv)), 0);
  // Only the Professional Fee portion of a quotation counts as business volume — see
  // professionalFeeAmount above (handles quotations that mix Professional + Government Fee items).
  const quoteAmount = (q) => professionalFeeAmount(q.items, q.orderDiscount, q.feeType, q.orderDiscountType);

  const periodQuotes = state.quotations.filter(q => q.status === "Approved" && q.feeType !== "Government Fee" && inRange(q.createdAt, range));
  const businessVolume = periodQuotes.reduce((a,q) => a + quoteBusinessVolume(q, state.serviceCosts), 0);
  const periodInvoices = state.invoices.filter(inv => inv.feeType !== "Government Fee" && inRange(inv.createdAt, range));
  const periodInvoiced = periodInvoices.reduce((a,inv)=>a+inv.amount,0);
  // Professional Fee only — Government Fee collected is a pass-through, never Address Gateway's
  // own revenue, so it's excluded here the same way "Pending collection" above excludes it.
  const periodCollected = state.invoices.reduce((a,inv) => a + inv.payments.filter(p=>inRange(p.date, range)).reduce((x,p)=>x+pfPortionOfPayment(inv,p),0), 0);
  const periodLeads = state.leads.filter(l => inRange(l.createdAt, range)).length;
  const periodJobsCompleted = state.jobCards.filter(j => j.status==="Completed" && j.statusLog?.some(s=>s.status==="Completed" && inRange(s.at, range))).length;

  // Real "vs. last period" trend badges on the period-scoped KPI cards below — each one reruns
  // the exact same filter over the equal-length stretch immediately before the current range, so
  // the percentage is an honest comparison, not a placeholder. A KPI that's a live snapshot
  // (Pipeline value, Pending collection, ...) rather than a period total has no such badge —
  // there's no meaningful "previous period" for a current balance.
  const prevRange = previousPeriodRange(range);
  const prevPeriodLeads = state.leads.filter(l => inRange(l.createdAt, prevRange)).length;
  const prevBusinessVolume = state.quotations.filter(q => q.status === "Approved" && q.feeType !== "Government Fee" && inRange(q.createdAt, prevRange))
    .reduce((a,q) => a + quoteBusinessVolume(q, state.serviceCosts), 0);
  const prevPeriodJobsCompleted = state.jobCards.filter(j => j.status==="Completed" && j.statusLog?.some(s=>s.status==="Completed" && inRange(s.at, prevRange))).length;
  const prevPeriodInvoiced = state.invoices.filter(inv => inv.feeType !== "Government Fee" && inRange(inv.createdAt, prevRange)).reduce((a,inv)=>a+inv.amount,0);
  const prevPeriodCollected = state.invoices.reduce((a,inv) => a + inv.payments.filter(p=>inRange(p.date, prevRange)).reduce((x,p)=>x+pfPortionOfPayment(inv,p),0), 0);

  // Leads handed to this user by the Lead Manager vs. ones they brought in themselves. assignedAt
  // is only ever stamped on a central-distribution hand-off (see leads.routes.js), so it's exactly
  // what separates the two — a rep's self-added lead is owned from creation and never gets one.
  const myAssignedLeads = state.leads.filter(l => l.owner === userId && l.assignedAt).length;
  const myOwnLeads = state.leads.filter(l => l.owner === userId && !l.assignedAt).length;

  // Total value quoted in the period, regardless of outcome — the top of the funnel, where
  // "Business volume" above counts only the Approved ones.
  const periodQuotationsValue = state.quotations.filter(q => inRange(q.createdAt, range)).reduce((a,q) => a + quoteAmount(q), 0);
  const prevPeriodQuotationsValue = state.quotations.filter(q => inRange(q.createdAt, prevRange)).reduce((a,q) => a + quoteAmount(q), 0);
  // won_at was added to deals long after the table itself, so deals closed before that column
  // existed have none — fall back to createdAt, otherwise every historical win drops out entirely.
  const closedDealValue = state.deals
    .filter(d => d.stage === "Won" && inRange(d.wonAt || d.createdAt, range))
    .reduce((a,d) => a + d.value, 0);
  const prevClosedDealValue = state.deals
    .filter(d => d.stage === "Won" && inRange(d.wonAt || d.createdAt, prevRange))
    .reduce((a,d) => a + d.value, 0);
  // GET /invoices deliberately also hands a plain sales_exec any invoice with no linked sales
  // order (e.g. subscription billing) so someone is responsible for chasing it — but that means
  // the exact same unattributed balance lands in every sales_exec's invoice list identically, not
  // just whoever actually sold the underlying business. Summed blind, "Pending collection" ends up
  // double-(triple-, ...)counting that shared balance into every rep's own figure. Every other role
  // that reaches this KPI (sales_manager, admin-tier, ...) gets a genuinely unscoped invoice list
  // from the backend, so `outstanding` is already the true company-wide total for them — only
  // sales_exec needs restricting to invoices actually traceable back to their own quotations.
  const myQuotationIds = new Set(state.quotations.filter(q => q.owner === userId).map(q => q.id));
  const mySalesOrderIds = new Set(state.salesOrders.filter(so => myQuotationIds.has(so.quotationId)).map(so => so.id));
  const myOutstanding = state.invoices
    .filter(inv => inv.salesOrderId && mySalesOrderIds.has(inv.salesOrderId))
    .reduce((a,inv) => a + Math.max(0, inv.professionalFeeAmount - paidTowardProfessionalFee(inv)), 0);

  const jobsInProgress = state.jobCards.filter(j => ["Assigned","In Progress","On Hold"].includes(j.status)).length;
  const jobsCompleted = state.jobCards.filter(j => j.status === "Completed").length;
  const jobsCancelled = state.jobCards.filter(j => j.status === "Cancelled").length;
  // A Scarified/Closed customer is no longer an active client — flagging its expired KYC
  // documents on the company-wide Dashboard would just be noise nobody needs to act on. Also
  // scoped to "Address Gateway Customers" only (real, confirmed business — has a Sales Order,
  // Invoice, or Job Card) — a lead/data-entry-only "Others" profile has no live engagement to
  // chase KYC paperwork for yet.
  const expiringDocs = state.customers.filter(c => c.status !== "Scarified/Closed" && c.category === "Address Gateway Customers").flatMap(c => [
    ...c.docs.filter(d => docState(d.expiry).label !== "Valid").map(d => ({ ...d, label: c.name })),
    ...c.employees.flatMap(emp => emp.docs.filter(d => docState(d.expiry).label !== "Valid").map(d => ({ ...d, label: `${c.name} — ${emp.name}` }))),
  ]);

  // Admin/Accounts-only reminder feed — a one-time notification+email already fired for these (see
  // src/services/companyFinanceJobs.js) once they crossed their due window, but this card stays
  // live and visible the whole time something is unresolved, same as the expiry watchlist above.
  const canSeeCompanyFinance = ADMIN_LIKE.includes(role) || role === "accounts";
  const upcomingCheques = state.cheques.filter(c => c.status === "Pending" && new Date(c.depositDate) - new Date() <= 7*86400000);
  const upcomingRenewals = state.companySoftwareSubscriptions.filter(s => s.status === "Active" && new Date(s.renewalDate) - new Date() <= 14*86400000);

  const myJobs = state.jobCards.filter(j => j.assignees.includes(userId));

  // Every user's Dashboard shows this — not just sales — since a closed deal is company-wide good
  // news. Grouped by salesperson (a person can close more than one in a day) and keyed off won_at
  // (when the deal actually closed), not created_at (when it was first opened, possibly weeks ago).
  const [showAllClosed, setShowAllClosed] = useState(false);
  const today = daysFromNow(0);
  const todayWonDeals = state.deals.filter(d => d.stage === "Won" && (d.wonAt || "").slice(0,10) === today);
  // Credit goes to whoever the deal's quotation is actually attributed to right now, not the
  // deal's own (possibly stale) owner — an admin can reassign a quotation's "Sales person"
  // independently of the deal's owner (see QuoteDetailModal), precisely so a deal opened by one
  // rep but actually sold by another attributes correctly. Same resolution the backend already
  // uses for a Sales Order/Invoice's own salesPerson: latest quotation's owner, falling back to
  // the deal's own owner only when it has no quotation yet.
  const dealQuotesFor = (d) => state.quotations.filter(q => q.dealId === d.id).sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
  const ownerForDeal = (d) => dealQuotesFor(d)[0]?.owner || d.owner;
  const closedByOwner = {};
  todayWonDeals.forEach(d => { const uid = ownerForDeal(d); if (uid) (closedByOwner[uid] ||= []).push(d); });
  const closedOwners = Object.entries(closedByOwner)
    .map(([uid, deals]) => ({ employee: state.employees.find(e=>e.id===uid), deals }))
    .filter(x => x.employee)
    .sort((a,b) => b.deals.length - a.deals.length);
  // Admin-tier + Sales Manager only — jumping straight from a closed-deal badge to its quotation
  // is a management "go verify what was actually sold" action, not something every role needs.
  const canJumpToQuotation = ADMIN_LIKE.includes(role) || role === "sales_manager";
  const goToDealQuotation = (d) => {
    const q = dealQuotesFor(d)[0];
    if (!q) return;
    onViewQuotation?.(q.id, true);
    setPage("quotations");
    setShowAllClosed(false);
  };

  // Same model as today's closed deals above, but for Job Cards — a job card has no single
  // completedAt column (unlike a deal's wonAt), so "today" and "who" are read off its own
  // statusLog: the most recent 'Completed' entry stamped today, and whoever performed it.
  const [showAllCompletedJobs, setShowAllCompletedJobs] = useState(false);
  const completedTodayLog = (j) => [...(j.statusLog || [])].reverse().find(s => s.status === "Completed" && (s.at || "").slice(0,10) === today);
  const todayCompletedJobs = state.jobCards.filter(j => j.status === "Completed" && completedTodayLog(j));
  const completedByCompleter = {};
  todayCompletedJobs.forEach(j => { const by = completedTodayLog(j)?.by; if (by) (completedByCompleter[by] ||= []).push(j); });
  const completedJobCompleters = Object.entries(completedByCompleter)
    .map(([uid, jobs]) => ({ employee: state.employees.find(e=>e.id===uid), jobs }))
    .filter(x => x.employee)
    .sort((a,b) => b.jobs.length - a.jobs.length);

  // Same model again, for Tasks (the general Tasks module, not Sales Daily Tasks) — credited to
  // the assignee, not whoever performed the Completed status transition. Unlike a job card, a
  // task's Completed step is an approval action (the assignee submits via Pending Approval, then
  // a manager/admin marks it Completed) — crediting the log's `by` would attribute the work to
  // whoever approved it instead of whoever actually did it.
  const [showAllCompletedTasks, setShowAllCompletedTasks] = useState(false);
  const todayCompletedTasks = state.tasks.filter(t => t.status === "Completed" && completedTodayLog(t));
  const completedByTaskCompleter = {};
  todayCompletedTasks.forEach(t => { if (t.assignedTo) (completedByTaskCompleter[t.assignedTo] ||= []).push(t); });
  const completedTaskCompleters = Object.entries(completedByTaskCompleter)
    .map(([uid, tasks]) => ({ employee: state.employees.find(e=>e.id===uid), tasks }))
    .filter(x => x.employee)
    .sort((a,b) => b.tasks.length - a.tasks.length);

  // Top customers by Professional Fee business volume within the selected period.
  const byCustomer = {};
  periodQuotes.forEach(q => { byCustomer[q.customer] = (byCustomer[q.customer]||0) + quoteBusinessVolume(q, state.serviceCosts); });
  const topCustomers = Object.entries(byCustomer).sort((a,b)=>b[1]-a[1]).slice(0,6);

  // Per-salesperson leads/deals/quotations/collections breakdown — admin and sales managers see the
  // whole team; a sales_exec sees the exact same layout scoped to just themselves, so "their own
  // dashboard follows the same type" as the team view instead of getting a different design.
  const isSalesTeamRole = isSalesRole(role);
  const salesOwners = role === "sales_exec"
    ? state.employees.filter(e => e.id === userId)
    : state.employees.filter(e => e.active && (e.roles.includes("sales_exec") || e.roles.includes("sales_manager")));
  const salesPersonRows = !isSalesTeamRole ? [] : salesOwners.map(owner => {
    const leads = state.leads.filter(l => l.owner===owner.id && inRange(l.createdAt, range));
    const allOwnedDealIds = new Set(state.deals.filter(d => d.owner===owner.id).map(d => d.id));
    const deals = state.deals.filter(d => d.owner===owner.id && inRange(d.createdAt, range));
    const dealsWon = deals.filter(d => d.stage==="Won").length;
    const quotes = state.quotations.filter(q => ((q.dealId && allOwnedDealIds.has(q.dealId)) || q.owner===owner.id) && inRange(q.createdAt, range));
    const quoteIds = new Set(quotes.map(q=>q.id));
    const salesOrders = state.salesOrders.filter(so => quoteIds.has(so.quotationId));
    const soIds = new Set(salesOrders.map(so=>so.id));
    const invoices = state.invoices.filter(inv => soIds.has(inv.salesOrderId) && inRange(inv.createdAt, range));
    const businessVol = quotes.filter(q => q.status==="Approved" && q.feeType!=="Government Fee").reduce((a,q)=>a+quoteBusinessVolume(q, state.serviceCosts),0);
    const collected = invoices.reduce((a,inv)=>a+inv.payments.reduce((x,p)=>x+pfPortionOfPayment(inv,p),0),0);
    const pendingCollection = invoices.reduce((a,inv)=>a+Math.max(0, inv.professionalFeeAmount - paidTowardProfessionalFee(inv)),0);
    const pendingLeads = leads.filter(l => !["Qualified","Unqualified","Converted"].includes(l.status)).length;
    const pendingQuotes = quotes.filter(q => !["Approved","Rejected","Expired"].includes(q.status)).length;
    return { owner, leadsCount: leads.length, dealsCount: deals.length, dealsWon, quotesCount: quotes.length,
      businessVolume: businessVol, collected, pendingCollection, pendingLeads, pendingQuotes };
  }).sort((a,b) => b.businessVolume - a.businessVolume);

  // Customers with an outstanding Professional Fee balance, for the red "Balance due — follow up"
  // box below — always scoped to this logged-in user's own respective customers only, regardless
  // of role (never a company-wide list, even for Sales Manager/Admin-tier). Grouped by customer,
  // not invoice, so someone with several unpaid invoices shows up once with their combined balance.
  const followUpInvoices = state.invoices.filter(inv => inv.salesOrderId && mySalesOrderIds.has(inv.salesOrderId));
  const followUpByCustomer = {};
  followUpInvoices.forEach(inv => {
    const bal = Math.max(0, inv.professionalFeeAmount - paidTowardProfessionalFee(inv));
    if (bal <= 0.005) return;
    const key = inv.customerId || inv.customer;
    if (!key) return;
    if (!followUpByCustomer[key]) followUpByCustomer[key] = { customerId: inv.customerId, name: inv.customer, balance: 0, invoiceCount: 0, nextPaymentDate: null };
    followUpByCustomer[key].balance += bal;
    followUpByCustomer[key].invoiceCount += 1;
    if (inv.nextPaymentDate && (!followUpByCustomer[key].nextPaymentDate || inv.nextPaymentDate < followUpByCustomer[key].nextPaymentDate)) {
      followUpByCustomer[key].nextPaymentDate = inv.nextPaymentDate;
    }
  });
  const followUpCustomers = Object.values(followUpByCustomer).sort((a,b) => b.balance - a.balance);

  // Sales Daily Tasks widget data — same shape userTaskSnapshot expects everywhere it's used
  // (this Dashboard block, the Reports tab, and the Sales Daily Tasks page itself).
  const salesTaskData = { logs: state.salesTaskLogs || [], quotations: state.quotations, salesOrders: state.salesOrders, invoices: state.invoices };

  // Content Creator's own tasks and their 9-stage production progress — only ever computed for
  // that role, but cheap enough (own tasks are already scoped server-side) to just build unconditionally.
  const myContentTasks = role === "content_creator"
    ? state.tasks.filter(t => t.assignedTo === userId && t.contentStages?.length > 0).map(t => ({ task: t, snap: contentStageSnapshot(t.contentStages) }))
    : [];
  const myContentActive = myContentTasks.filter(({ task: t }) => !["Completed","Rejected","Cancelled"].includes(t.status));
  const myContentOnTime = myContentTasks.reduce((a,{snap})=>a+snap.onTimeCount, 0);
  const myContentLate = myContentTasks.reduce((a,{snap})=>a+snap.lateCount, 0);
  const myContentOnTimePct = (myContentOnTime + myContentLate) > 0 ? Math.round((myContentOnTime / (myContentOnTime + myContentLate)) * 100) : 100;
  const myContentStagesDone = myContentTasks.reduce((a,{snap})=>a+snap.completedCount, 0);

  // --- Charts tab data -------------------------------------------------------------------------
  const [chartTab, setChartTab] = useState("charts");
  // A lightweight "log a lead" action for roles that don't get the full Leads page (only
  // admin-tier/sales_manager/sales_exec do — see NAV in App.jsx) — everyone else can still capture
  // an enquiry they come across without seeing the Leads list/pipeline. A Viewer never gets this
  // either, being strictly read-only everywhere.
  // Ops Manager/Ops Member now have the full Leads page (own-data-scoped) via NAV, so the
  // Dashboard quick-add would just be a second, redundant "add lead" entry point for them.
  const canQuickAddLead = !isSalesRole(role) && role !== "viewer" && role !== "ops_manager" && role !== "ops_member" && role !== "pro_head" && role !== "pro";
  const [showQuickAddLead, setShowQuickAddLead] = useState(false);
  const [showPostUpdate, setShowPostUpdate] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);

  // Operational, cross-service view of every Company Formation job card's progress — the people
  // who actually run that work (Ops Manager, PRO Head/PRO) plus oversight roles (Admin-tier,
  // Viewer). Everyone else already gets their own Dashboard tabs and doesn't need this one.
  const canSeeFormations = ADMIN_LIKE.includes(role) || ["viewer", "pro_head", "pro", "ops_manager"].includes(role);
  const [showDoneFormations, setShowDoneFormations] = useState(false);
  const formationJobs = state.jobCards.filter(j => (j.service || "").includes("Company Formation"));
  const formationStatusColors = { Created:"var(--ink-soft)", Assigned:"var(--info)", "In Progress":"var(--gold)", "On Hold":"var(--warning)", Completed:"var(--success)", Cancelled:"var(--danger)" };
  const formationStatusCounts = Object.keys(formationStatusColors)
    .map(s => ({ label: s, value: formationJobs.filter(j => j.status === s).length, color: formationStatusColors[s] }));
  const visibleFormationJobs = (showDoneFormations ? formationJobs : formationJobs.filter(j => !["Completed", "Cancelled"].includes(j.status)))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const dealStageColors = { Open:"var(--info)", "Quotation Sent":"var(--gold)", Won:"var(--success)", Lost:"var(--danger)" };
  const dealsByStage = ["Open","Quotation Sent","Won","Lost"].map(stage => ({
    label: stage, value: state.deals.filter(d=>d.stage===stage).length, color: dealStageColors[stage],
  }));

  const jobStatusColors = { "Pending Approval":"var(--warning)", Created:"var(--ink-soft)", Assigned:"var(--info)", "In Progress":"var(--gold)", "On Hold":"var(--warning)", Completed:"var(--success)", Cancelled:"var(--danger)" };
  const jobsByStatus = ["Pending Approval","Created","Assigned","In Progress","On Hold","Completed","Cancelled"]
    .map(s => ({ label:s, value: state.jobCards.filter(j=>j.status===s).length, color: jobStatusColors[s] }))
    .filter(d => d.value > 0);

  const sourcePalette = ["var(--brand)","var(--gold)","var(--info)","var(--success)","var(--danger)","var(--warning)"];
  const sourceCounts = {};
  state.leads.forEach(l => { const s = l.source || "Other"; sourceCounts[s] = (sourceCounts[s]||0) + 1; });
  const leadsBySource = Object.entries(sourceCounts).sort((a,b)=>b[1]-a[1]).slice(0,6)
    .map(([label,value],i) => ({ label, value, color: sourcePalette[i % sourcePalette.length] }));

  const invoiceStatusColors = { Sent:"var(--info)", "Partially Paid":"var(--warning)", Paid:"var(--success)", Overdue:"var(--danger)" };
  const invoicesByStatus = ["Sent","Partially Paid","Paid","Overdue"]
    .map(s => ({ label:s, value: state.invoices.filter(i=>i.status===s).length, color: invoiceStatusColors[s] }))
    .filter(d => d.value > 0);

  // Trailing 6 months, oldest first.
  const monthKeys = [], monthLabels = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    monthKeys.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`);
    monthLabels.push(d.toLocaleDateString("en-GB", { month:"short" }));
  }
  const volumeByMonth = monthKeys.map(key =>
    state.quotations.filter(q => q.status==="Approved" && q.feeType!=="Government Fee" && (q.createdAt||"").slice(0,7)===key)
      .reduce((a,q)=>a+quoteBusinessVolume(q, state.serviceCosts), 0)
  );
  const collectedByMonth = monthKeys.map(key =>
    state.invoices.reduce((a,inv) => a + inv.payments.filter(p=>(p.date||"").slice(0,7)===key).reduce((x,p)=>x+pfPortionOfPayment(inv,p),0), 0)
  );

  // Every card's footer names what it's actually counting — the current period for anything
  // filtered by the period picker above, or what kind of live snapshot it is otherwise (a
  // snapshot never gets a trend badge either; see pctChange above for why).
  const periodLabel = PERIODS.find(p => p.key === period)?.label || "This period";

  // Shown on every role's dashboard, whatever else that role sees — leads handed to you and leads
  // you sourced yourself are tracked separately so neither hides inside a single combined count.
  // Lifetime counts (not period-filtered), so no trend badge.
  const myLeadKpis = [
    { label: "Assigned leads", value: myAssignedLeads, page: "leads", sub: "By the Lead Manager" },
    { label: "My leads", value: myOwnLeads, page: "leads", sub: "Self-sourced" },
  ];
  // The money funnel: quoted -> won -> collected -> still owed. Collected is period-scoped;
  // pending is the live total owed across all invoices, since a balance isn't a period figure.
  const valueKpis = [
    { label: "Quotations value", value: money(periodQuotationsValue), page: "quotations", sub: periodLabel, trend: pctChange(periodQuotationsValue, prevPeriodQuotationsValue) },
    { label: "Closed deal value", value: money(closedDealValue), page: "deals", sub: periodLabel, trend: pctChange(closedDealValue, prevClosedDealValue) },
    { label: "Payment collected", value: money(periodCollected), page: "invoices", sub: periodLabel, trend: pctChange(periodCollected, prevPeriodCollected) },
    { label: "Pending collection", value: money(role === "sales_exec" ? myOutstanding : outstanding), page: "invoices", sub: "Outstanding now" },
  ];

  // Every KPI links to the page it's counted from — clicking the number takes you straight there
  // instead of leaving you to find the right nav item yourself.
  const kpis = ["ops_manager","ops_member","pro_head","pro"].includes(role) ? [
    { label: "Jobs in progress", value: jobsInProgress, page: "jobs", sub: "Right now" },
    { label: "Completed", value: jobsCompleted, page: "jobs", sub: "All time" },
    { label: "Cancelled", value: jobsCancelled, page: "jobs", sub: "All time" },
    { label: (role === "ops_member" || role === "pro") ? "Assigned to me" : "Unassigned jobs", value: (role === "ops_member" || role === "pro") ? myJobs.length : state.jobCards.filter(j=>j.assignees.length===0).length, page: "jobs", sub: "Right now" },
    ...myLeadKpis,
  ] : role === "accounts" ? [
    { label: "Outstanding balance", value: money(outstanding), page: "invoices", sub: "Live balance" },
    { label: "Invoiced this period", value: money(periodInvoiced), page: "invoices", sub: periodLabel, trend: pctChange(periodInvoiced, prevPeriodInvoiced) },
    { label: "Collected this period", value: money(periodCollected), page: "invoices", sub: periodLabel, trend: pctChange(periodCollected, prevPeriodCollected) },
    { label: "Paid in full", value: state.invoices.filter(i=>i.status==="Paid").length, page: "invoices", sub: "All time" },
    ...myLeadKpis,
  ] : role === "hr" ? [
    { label: "Employees", value: state.employees.length, page: "hr", sub: "Active now" },
    { label: "Documents expiring", value: state.employees.flatMap(e=>e.docs).filter(d=>docState(d.expiry).label!=="Valid").length, page: "hr", sub: "Needs attention" },
    ...myLeadKpis,
  ] : role === "lead_manager" ? [
    { label: "Leads assigned", value: state.leads.filter(l=>l.assignedAt).length, page: "leadAssignment", sub: "All time" },
    { label: "SLA overdue", value: state.leads.filter(l=>l.slaViolated || (l.slaDueAt && new Date(l.slaDueAt) < new Date() && !(l.followUps||[]).some(f=>f.at && new Date(f.at)>=new Date(l.assignedAt)))).length, page: "leadAssignment", sub: "Right now" },
    { label: "Unassigned leads", value: state.leads.filter(l=>!l.owner).length, page: "leadAssignment", sub: "Right now" },
    ...myLeadKpis,
    ...valueKpis,
  ] : role === "content_creator" ? [
    { label: "Active tasks", value: myContentActive.length, page: "tasks", sub: "In progress" },
    { label: "Stages completed", value: myContentStagesDone, page: "tasks", sub: "All time" },
    { label: "On-time delivery", value: `${myContentOnTimePct}%`, page: "tasks", sub: "All time" },
  ] : [
    { label: "New leads this period", value: periodLeads, page: "leads", sub: periodLabel, trend: pctChange(periodLeads, prevPeriodLeads) },
    { label: "Pipeline value", value: money(pipelineValue), page: "deals", sub: "Open deals" },
    { label: "Business volume this period", value: money(businessVolume), page: "quotations", sub: periodLabel, trend: pctChange(businessVolume, prevBusinessVolume) },
    { label: "Job cards completed", value: periodJobsCompleted, page: "jobs", sub: periodLabel, trend: pctChange(periodJobsCompleted, prevPeriodJobsCompleted) },
    ...myLeadKpis,
    ...valueKpis,
  ];

  const [activityBadgeDismissed, setActivityBadgeDismissed] = useState(() => {
    try { return localStorage.getItem("agw_badge_activity_finder_dismissed") === "1"; } catch { return false; }
  });
  const dismissActivityBadge = () => {
    setActivityBadgeDismissed(true);
    try { localStorage.setItem("agw_badge_activity_finder_dismissed", "1"); } catch { /* storage unavailable: badge just reappears next visit */ }
  };

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 16, flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0 }}>
          <button className={`tab ${chartTab==="overview"?"active":""}`} onClick={()=>setChartTab("overview")}>Overview</button>
          <button className={`tab ${chartTab==="charts"?"active":""}`} onClick={()=>setChartTab("charts")}>Charts</button>
          {canSeeFormations && <button className={`tab ${chartTab==="formations"?"active":""}`} onClick={()=>setChartTab("formations")}>Formations status</button>}
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          {canQuickAddLead && <button className="btn btn-primary" onClick={()=>setShowQuickAddLead(true)}><Plus size={15}/> Log a lead</button>}
          {myCloudLink && (
            <a href={myCloudLink} target="_blank" rel="noreferrer" className="btn btn-sm" style={{ textDecoration:"none" }}>
              <Link2 size={13} style={{marginRight:6}}/> My Google Drive
            </a>
          )}
          <AttendanceSignButton />
        </div>
      </div>
      {!activityBadgeDismissed && (
        <div style={{ display:"inline-flex", alignItems:"center", gap:8, marginBottom:16, padding:"4px 6px 4px 4px", borderRadius:999, background:"var(--brand-tint)", color:"var(--brand)", fontSize:12.5 }}>
          <span style={{ background:"var(--brand)", color:"#fff", borderRadius:999, padding:"2px 8px", fontSize:11, fontWeight:600 }}>New</span>
          <span>Activity search added</span>
          <button type="button" onClick={()=>setPage("activityFinder")}
            style={{ border:"none", background:"transparent", color:"inherit", font:"inherit", fontWeight:600, textDecoration:"underline", cursor:"pointer", padding:0 }}>Try it</button>
          <button type="button" aria-label="Dismiss" onClick={dismissActivityBadge}
            style={{ border:"none", background:"transparent", color:"inherit", cursor:"pointer", padding:2, display:"flex" }}><X size={13} /></button>
        </div>
      )}
      {showQuickAddLead && <LeadFormModal state={state} dispatch={dispatch} userId={userId} editLead={null} onClose={()=>setShowQuickAddLead(false)} />}

      {(() => {
        // state.notifications already arrives server-scoped to this account's audience (see
        // myAudienceFilter, notifications.routes.js) — no extra role filtering needed here, just
        // picking out the "system_update" type and showing the most recent few.
        const whatsNew = state.notifications.filter(n => n.type === "system_update")
          .sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
        const isAdmin = ADMIN_LIKE.includes(role);
        const unread = whatsNew.filter(n => !n.read).length;
        if (!whatsNew.length && !isAdmin) return null;
        return (
          <>
            {/* Closed by default — a tab against the right edge, not a permanent card taking up
                Dashboard space. Opens the panel below on click. */}
            <button type="button" className="whats-new-tab" onClick={()=>setWhatsNewOpen(true)}>
              <Star size={13}/> What's new
              {unread > 0 && <span className="whats-new-dot" />}
            </button>
            {whatsNewOpen && (
              <>
                <div className="whats-new-backdrop" onClick={()=>setWhatsNewOpen(false)} />
                <div className="whats-new-panel">
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: whatsNew.length ? 10 : 0 }}>
                    <strong style={{ fontSize:14 }}><Star size={14} style={{verticalAlign:-2,marginRight:6,color:"var(--gold)"}}/>What's new</strong>
                    <button className="btn btn-sm btn-ghost" style={{padding:4}} onClick={()=>setWhatsNewOpen(false)}><X size={15}/></button>
                  </div>
                  <div style={{ display:"flex", gap:8, marginBottom: whatsNew.length ? 10 : 0 }}>
                    {isAdmin && <button className="btn btn-sm btn-ghost" onClick={()=>setShowPostUpdate(true)}><Plus size={13}/> Post update</button>}
                    {whatsNew.length > 0 && <button className="btn btn-sm btn-ghost" onClick={()=>{ setWhatsNewOpen(false); setPage("notifications"); }}>View all</button>}
                  </div>
                  {whatsNew.length === 0
                    ? <div className="side-note" style={{ marginTop:0 }}>No updates posted yet.</div>
                    : whatsNew.map((n, i) => (
                      <div key={n.id} style={{ padding:"8px 0", borderBottom: i < whatsNew.length-1 ? "1px solid var(--hair)" : "none", cursor: n.read ? "default" : "pointer" }}
                        onClick={()=>!n.read && dispatch({type:"MARK_NOTIF_READ", id:n.id})}>
                        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                          {!n.read && <span style={{width:7,height:7,borderRadius:"50%",background:"var(--brand)",flexShrink:0}}/>}
                          <span style={{ fontSize:13, fontWeight: n.read ? 400 : 600 }}>{n.title}</span>
                        </div>
                        {n.body && <div style={{ fontSize:12, color:"var(--ink-soft)", marginTop:2 }}>{n.body}</div>}
                        <div style={{ fontSize:11, color:"var(--ink-soft)", marginTop:3 }}>{fmtDate(n.createdAt)}</div>
                      </div>
                    ))}
                </div>
              </>
            )}
          </>
        );
      })()}
      {showPostUpdate && <PostUpdateModal dispatch={dispatch} onClose={()=>setShowPostUpdate(false)} />}

      {chartTab === "overview" && <>
      {role === "content_creator" && (
        <div className="agw-card" style={{ marginBottom: 20 }}>
          <strong style={{ fontSize: 14 }}>My Content Production</strong>
          <div style={{ marginTop: 10, display:"flex", gap:28, flexWrap:"wrap", alignItems:"center" }}>
            <ProgressRing pct={myContentOnTimePct} label="On-time delivery" />
            <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
              <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>Active tasks: <strong style={{ color:"var(--ink)" }}>{myContentActive.length}</strong></div>
              <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>Stages completed: <strong style={{ color:"var(--ink)" }}>{myContentStagesDone}</strong></div>
              <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>On time / Late: <strong style={{ color:"var(--ink)" }}>{myContentOnTime} / {myContentLate}</strong></div>
            </div>
          </div>
          {myContentActive.length === 0 ? (
            <div className="side-note" style={{ marginTop:14 }}>No active content tasks right now.</div>
          ) : (
            <div style={{ marginTop:14 }}>
              {myContentActive.map(({ task: t, snap }) => (
                <div key={t.id} style={{ padding:"8px 0", borderBottom:"1px solid var(--hair)" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8 }}>
                    <span style={{ fontSize:13, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t.title}</span>
                    <span style={{ fontSize:11.5, color:"var(--ink-soft)", flexShrink:0 }}>
                      {snap.currentIndex < CONTENT_STAGES.length ? CONTENT_STAGES[snap.currentIndex] : "Delivered"}
                    </span>
                  </div>
                  <div style={{ background:"var(--page)", borderRadius:6, height:6, overflow:"hidden", marginTop:4 }}>
                    <div style={{ width:`${snap.completionPct}%`, height:"100%", background: progressColor(snap.completionPct), borderRadius:6 }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {role === "sales_exec" && state.salesTaskDefs?.length > 0 && (
        <div className="agw-card" style={{ marginBottom: 20 }}>
          <strong style={{ fontSize: 14 }}>My Sales Daily Tasks</strong>
          <div style={{ marginTop: 10 }}>
            {(() => {
              const salesTaskToday_ = salesTaskToday();
              const todaySnap = userTaskSnapshot(state.salesTaskDefs, salesTaskData, userId, salesTaskToday_, salesTaskToday_);
              const weekSnap = userTaskSnapshot(state.salesTaskDefs, salesTaskData, userId, firstOfWeekStr(), salesTaskToday_);
              const monthSnap = userTaskSnapshot(state.salesTaskDefs, salesTaskData, userId, firstOfMonthStr(), salesTaskToday_);
              return (
                <div style={{ display:"flex", gap:28, flexWrap:"wrap", alignItems:"center" }}>
                  <ProgressRing pct={todaySnap.completionPct} color={dailyCompletionColor(todaySnap.completionPct)} label="Daily performance" />
                  <ProgressRing pct={weekSnap.completionPct} color={dailyCompletionColor(weekSnap.completionPct)} label="Weekly performance" />
                  <ProgressRing pct={monthSnap.completionPct} color={dailyCompletionColor(monthSnap.completionPct)} label="Monthly performance" />
                  <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
                    <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>Today's task completion: <strong style={{ color:"var(--ink)" }}>{todaySnap.completionPct}%</strong></div>
                    <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>Revenue achieved (today): <strong style={{ color:"var(--ink)" }}>{money(todaySnap.revenue)}</strong></div>
                    <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>Sales achieved (today): <strong style={{ color:"var(--ink)" }}>{money(todaySnap.sales)}</strong></div>
                    <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>Pending tasks: <strong style={{ color:"var(--ink)" }}>{todaySnap.pendingCount}</strong></div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
      {showPeriod && (
        <div style={{ marginBottom: 16 }}>
          <PeriodFilter period={period} setPeriod={setPeriod} customFrom={customFrom} setCustomFrom={setCustomFrom} customTo={customTo} setCustomTo={setCustomTo} />
        </div>
      )}

      {/* auto-fit rather than one column per KPI: with the lead + value cards there can be ten of
          them, and a single forced row would squeeze each one down to an unreadable sliver. */}
      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", marginBottom: 20 }}>
        {kpis.map(k => (
          <div className="agw-card" key={k.label} onClick={k.page ? () => setPage(k.page) : undefined}
            style={k.page ? { cursor: "pointer" } : undefined}
            title={k.page ? "View details" : undefined}>
            <div className="kpi-top">
              <span className="kpi-label">{k.label}</span>
              {k.trend != null && (
                <span className={`kpi-trend ${k.trend >= 0 ? "up" : "down"}`}>{k.trend >= 0 ? "▲" : "▼"} {Math.abs(k.trend)}%</span>
              )}
            </div>
            <div className="kpi-value disp">{k.value}</div>
            <div className="kpi-foot">
              <span>{k.sub}</span>
              {k.page && <ChevronRight size={12} />}
            </div>
          </div>
        ))}
      </div>

      <div className="agw-card" style={{ marginBottom: 20 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 10 }}>
          <strong style={{ fontSize: 14 }}>My tasks</strong>
          <button className="btn btn-sm btn-ghost" onClick={()=>setPage("tasks")}>View all <ChevronRight size={14}/></button>
        </div>
        {(() => {
          const myTasks = state.tasks.filter(t => t.assignedTo === userId && !["Completed","Rejected","Cancelled"].includes(t.status));
          return myTasks.length === 0 ? <Empty icon={ListChecks} text="No open tasks assigned to you." /> : (
            <div>
              {myTasks.slice(0,5).map(t => (
                <div key={t.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--hair)" }}>
                  <div style={{ fontSize:13, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", maxWidth:220 }}>{t.title}</div>
                  <Stamp tone={statusTone(t.status)}>{t.status}</Stamp>
                </div>
              ))}
            </div>
          );
        })()}
      </div>

      {closedOwners.length > 0 && (
        <div className="agw-card" style={{ marginBottom: 20, borderColor: "#F2C089" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 12, flexWrap:"wrap", gap:8 }}>
            <strong style={{ fontSize: 14 }}>🏆 Today's closed deals</strong>
            {closedOwners.length > 3 && <button className="btn btn-sm btn-ghost" onClick={()=>setShowAllClosed(true)}>View all {todayWonDeals.length}</button>}
          </div>
          <div style={{ display:"flex", gap:12, flexWrap:"wrap" }}>
            {closedOwners.slice(0,3).map(({ employee: e, deals }) => (
              <div key={e.id} style={{ display:"flex", alignItems:"center", gap:10, background:"var(--gold-tint)", borderRadius:12, padding:"8px 14px 8px 8px", cursor: canJumpToQuotation ? "pointer" : "default" }}
                onClick={canJumpToQuotation ? () => (deals.length === 1 ? goToDealQuotation(deals[0]) : setShowAllClosed(true)) : undefined}
                title={canJumpToQuotation ? (deals.length === 1 ? "Open this deal's quotation" : "View all — pick a deal to open its quotation") : undefined}>
                {e.photoUrl ? <img src={e.photoUrl} alt={e.name} style={{ width:36, height:36, borderRadius:"50%", objectFit:"cover" }} /> : <span className="avatar" style={{ width:36, height:36 }}>{e.initials}</span>}
                <div>
                  <div style={{ fontSize:13, fontWeight:600 }}>{e.name} 🏆</div>
                  <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{deals.length} deal{deals.length!==1?"s":""} closed today</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {showAllClosed && (
        <Modal title="🏆 Today's closed deals" sub={`${todayWonDeals.length} deal${todayWonDeals.length!==1?"s":""} closed across the team today`} onClose={()=>setShowAllClosed(false)}>
          {closedOwners.map(({ employee: e, deals }) => (
            <div key={e.id} style={{ padding:"10px 0", borderBottom:"1px solid var(--hair)" }}>
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                {e.photoUrl ? <img src={e.photoUrl} alt={e.name} style={{ width:36, height:36, borderRadius:"50%", objectFit:"cover", flexShrink:0 }} /> : <span className="avatar" style={{ width:36, height:36, flexShrink:0 }}>{e.initials}</span>}
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:13, fontWeight:600 }}>{e.name} 🏆</div>
                  {!canJumpToQuotation && <div style={{ fontSize:11.5, color:"var(--ink-soft)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{deals.map(d=>d.customer).join(", ")}</div>}
                </div>
                <Stamp tone="success">{deals.length}</Stamp>
              </div>
              {canJumpToQuotation && (
                <div style={{ marginTop:6, marginLeft:46, display:"flex", flexDirection:"column", gap:2 }}>
                  {deals.map(d => (
                    <button key={d.id} type="button" className="btn btn-sm btn-ghost" style={{ justifyContent:"flex-start", fontWeight:400 }}
                      onClick={()=>goToDealQuotation(d)} title="Open this deal's quotation">
                      {d.customer} <ChevronRight size={12} style={{marginLeft:"auto"}}/>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </Modal>
      )}

      {(() => {
        // Personal, not company-wide — this is "your quotation just got approved, go send it",
        // addressed only to the owner (see /:id/approve-discount), so it only ever shows up on
        // the Dashboard of the person who actually needs to act on it.
        const myApprovedQuotations = state.notifications.filter(n => n.type === "quotation_approved" && (n.createdAt||"").slice(0,10) === today);
        if (!myApprovedQuotations.length) return null;
        const goTo = (n) => {
          const qId = (n.body || "").split(" ")[0];
          if (!n.read) dispatch({type:"MARK_NOTIF_READ", id:n.id});
          onViewQuotation?.(qId, true);
          setPage("quotations");
        };
        return (
          <div className="agw-card" style={{ marginBottom: 20, borderColor: "#F2C089" }}>
            <strong style={{ fontSize: 14 }}>📋 Your quotations approved today</strong>
            <div style={{ marginTop: 10 }}>
              {myApprovedQuotations.map(n => (
                <div key={n.id} className={!n.read ? "quote-row-approved" : undefined}
                  style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 10px", borderRadius:8, cursor:"pointer", marginBottom:4 }}
                  onClick={()=>goTo(n)}>
                  <div style={{ fontSize:13 }}>{n.body}</div>
                  <button className="btn btn-sm btn-ghost" onClick={(e)=>{ e.stopPropagation(); goTo(n); }}><Eye size={13}/> View</button>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {completedJobCompleters.length > 0 && (
        <div className="agw-card" style={{ marginBottom: 20, borderColor: "#BFD9CB" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 12, flexWrap:"wrap", gap:8 }}>
            <strong style={{ fontSize: 14 }}>✅ Today's completed job cards</strong>
            {completedJobCompleters.length > 3 && <button className="btn btn-sm btn-ghost" onClick={()=>setShowAllCompletedJobs(true)}>View all {todayCompletedJobs.length}</button>}
          </div>
          <div style={{ display:"flex", gap:12, flexWrap:"wrap" }}>
            {completedJobCompleters.slice(0,3).map(({ employee: e, jobs }) => (
              <div key={e.id} style={{ display:"flex", alignItems:"center", gap:10, background:"var(--success-tint)", borderRadius:12, padding:"8px 14px 8px 8px", maxWidth:280 }}>
                {e.photoUrl ? <img src={e.photoUrl} alt={e.name} style={{ width:36, height:36, borderRadius:"50%", objectFit:"cover", flexShrink:0 }} /> : <span className="avatar" style={{ width:36, height:36, flexShrink:0 }}>{e.initials}</span>}
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:13, fontWeight:600 }}>{e.name} ✅</div>
                  <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{jobs.length} job card{jobs.length!==1?"s":""} completed today</div>
                  <div style={{ fontSize:11.5, color:"var(--ink-soft)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{jobs.map(j=>j.customer).join(", ")}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {showAllCompletedJobs && (
        <Modal title="✅ Today's completed job cards" sub={`${todayCompletedJobs.length} job card${todayCompletedJobs.length!==1?"s":""} completed across the team today`} onClose={()=>setShowAllCompletedJobs(false)}>
          {completedJobCompleters.map(({ employee: e, jobs }) => (
            <div key={e.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderBottom:"1px solid var(--hair)" }}>
              {e.photoUrl ? <img src={e.photoUrl} alt={e.name} style={{ width:36, height:36, borderRadius:"50%", objectFit:"cover", flexShrink:0 }} /> : <span className="avatar" style={{ width:36, height:36, flexShrink:0 }}>{e.initials}</span>}
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:600 }}>{e.name} ✅</div>
                <div style={{ fontSize:11.5, color:"var(--ink-soft)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{jobs.map(j=>j.customer).join(", ")}</div>
              </div>
              <Stamp tone="success">{jobs.length}</Stamp>
            </div>
          ))}
        </Modal>
      )}

      {completedTaskCompleters.length > 0 && (
        <div className="agw-card" style={{ marginBottom: 20, borderColor: "#BFD9CB" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 12, flexWrap:"wrap", gap:8 }}>
            <strong style={{ fontSize: 14 }}>✅ Today's completed tasks</strong>
            {completedTaskCompleters.length > 3 && <button className="btn btn-sm btn-ghost" onClick={()=>setShowAllCompletedTasks(true)}>View all {todayCompletedTasks.length}</button>}
          </div>
          <div style={{ display:"flex", gap:12, flexWrap:"wrap" }}>
            {completedTaskCompleters.slice(0,3).map(({ employee: e, tasks }) => (
              <div key={e.id} style={{ display:"flex", alignItems:"center", gap:10, background:"var(--success-tint)", borderRadius:12, padding:"8px 14px 8px 8px", maxWidth:280 }}>
                {e.photoUrl ? <img src={e.photoUrl} alt={e.name} style={{ width:36, height:36, borderRadius:"50%", objectFit:"cover", flexShrink:0 }} /> : <span className="avatar" style={{ width:36, height:36, flexShrink:0 }}>{e.initials}</span>}
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:13, fontWeight:600 }}>{e.name} ✅</div>
                  <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{tasks.length} task{tasks.length!==1?"s":""} completed today</div>
                  <div style={{ fontSize:11.5, color:"var(--ink-soft)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{tasks.map(t=>t.title).join(", ")}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {showAllCompletedTasks && (
        <Modal title="✅ Today's completed tasks" sub={`${todayCompletedTasks.length} task${todayCompletedTasks.length!==1?"s":""} completed across the team today`} onClose={()=>setShowAllCompletedTasks(false)}>
          {completedTaskCompleters.map(({ employee: e, tasks }) => (
            <div key={e.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderBottom:"1px solid var(--hair)" }}>
              {e.photoUrl ? <img src={e.photoUrl} alt={e.name} style={{ width:36, height:36, borderRadius:"50%", objectFit:"cover", flexShrink:0 }} /> : <span className="avatar" style={{ width:36, height:36, flexShrink:0 }}>{e.initials}</span>}
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:600 }}>{e.name} ✅</div>
                <div style={{ fontSize:11.5, color:"var(--ink-soft)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{tasks.map(t=>t.title).join(", ")}</div>
              </div>
              <Stamp tone="success">{tasks.length}</Stamp>
            </div>
          ))}
        </Modal>
      )}

      <div className="agw-grid" style={{ gridTemplateColumns: "1.4fr 1fr" }}>
        <div className="agw-card">
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 10 }}>
            <strong style={{ fontSize: 14 }}>Recent activity</strong>
          </div>
          {state.activity.length === 0
            ? <Empty icon={Clock} text="Nothing yet — create a lead to get started." />
            : <div>
                {state.activity.slice(0,10).map(a => (
                  <div key={a.id} style={{ display:"flex", gap:10, padding:"8px 0", borderBottom:"1px solid var(--hair)", fontSize:13 }}>
                    <Clock size={14} style={{ marginTop: 2, color: "var(--ink-soft)", flexShrink:0 }} />
                    <div>{a.text}<div style={{ fontSize:11, color:"var(--ink-soft)" }}>{fmtDate(a.at)}</div></div>
                  </div>
                ))}
              </div>}
        </div>

        <div className="agw-card">
          <strong style={{ fontSize: 14 }}>Document expiry watchlist</strong>
          <div style={{ marginTop: 10 }}>
            {expiringDocs.length === 0
              ? <Empty icon={ShieldCheck} text="All customer documents are valid." />
              : expiringDocs.slice(0,6).map(d => {
                  const st = docState(d.expiry);
                  return (
                    <div key={d.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--hair)" }}>
                      <div>
                        <div style={{ fontSize:13, fontWeight:500 }}>{d.label}</div>
                        <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{d.type}</div>
                      </div>
                      <Stamp tone={st.cls.replace("stamp-","")}>{st.label}</Stamp>
                    </div>
                  );
                })}
          </div>
          {expiringDocs.length > 0 && <button className="btn btn-sm btn-ghost" style={{marginTop:10}} onClick={()=>{ onOpenExpiredCustomers?.(); setPage("customersAddressGateway"); }}>View all customers <ChevronRight size={14}/></button>}
        </div>
      </div>

      {canSeeCompanyFinance && (upcomingCheques.length > 0 || upcomingRenewals.length > 0) && (
        <div className="agw-card" style={{ marginTop: 16 }}>
          <strong style={{ fontSize: 14 }}>Upcoming cheques & renewals</strong>
          <div style={{ marginTop: 10 }}>
            {[...upcomingCheques.map(c => ({ key:c.id, label:`${c.direction} cheque — ${c.partyName}`, sub:c.chequeNumber, date:c.depositDate })),
              ...upcomingRenewals.map(s => ({ key:s.id, label:s.softwareName, sub:"Software renewal", date:s.renewalDate }))]
              .sort((a,b) => new Date(a.date) - new Date(b.date))
              .map(item => {
                const due = dueState(item.date);
                return (
                  <div key={item.key} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--hair)" }}>
                    <div>
                      <div style={{ fontSize:13, fontWeight:500 }}>{item.label}</div>
                      <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{item.sub}</div>
                    </div>
                    <Stamp tone={due.cls.replace("stamp-","")}>{due.label}</Stamp>
                  </div>
                );
              })}
          </div>
          <button className="btn btn-sm btn-ghost" style={{marginTop:10}} onClick={()=>setPage("companyFinance")}>View all <ChevronRight size={14}/></button>
        </div>
      )}

      {showPeriod && (
        <div className="agw-card" style={{ marginTop: 16 }}>
          <strong style={{ fontSize: 14 }}>Top customers this period</strong>
          <div style={{ marginTop: 10 }}>
            {topCustomers.length === 0
              ? <Empty icon={UserCheck} text="No approved Professional Fee quotations in this period yet." />
              : topCustomers.map(([name, amt]) => (
                  <div key={name} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--hair)" }}>
                    <span style={{ fontSize:13 }}>{name}</span>
                    <span className="mono" style={{ fontSize:13 }}>{money(amt)}</span>
                  </div>
                ))}
          </div>
        </div>
      )}

      {isSalesTeamRole && (
        <div className="agw-card" style={{ marginTop: 16 }}>
          <strong style={{ fontSize: 14 }}>{role === "sales_exec" ? "My performance" : "Sales team performance"}</strong>
          <div style={{ marginTop: 10 }}>
            {salesPersonRows.length === 0 ? <Empty icon={Users} text="No sales activity in this period yet." /> : (
              <div style={{ overflowX:"auto" }}>
              <table className="agw-table">
                <thead><tr><th>Salesperson</th><th>Leads</th><th>Deals</th><th>Quotations</th><th>Collected</th><th>Pending</th></tr></thead>
                <tbody>
                  {salesPersonRows.map(r => (
                    <tr key={r.owner.id}>
                      <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{r.owner.initials}</span>{r.owner.name}</span></td>
                      <td>{r.leadsCount} <span style={{color:"var(--ink-soft)",fontSize:11}}>({r.pendingLeads} open)</span></td>
                      <td>{r.dealsCount} <span style={{color:"var(--ink-soft)",fontSize:11}}>({r.dealsWon} won)</span></td>
                      <td>{r.quotesCount} <span style={{color:"var(--ink-soft)",fontSize:11}}>({r.pendingQuotes} pending)</span></td>
                      <td className="mono" style={{color:"var(--success)"}}>{money(r.collected)}</td>
                      <td>{r.pendingCollection > 0 ? <span className="mono" style={{color:"var(--danger)"}}>{money(r.pendingCollection)}</span> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </div>
        </div>
      )}

      {isSalesTeamRole && role !== "sales_exec" && state.salesTaskDefs?.length > 0 && (
        <div className="agw-card" style={{ marginTop: 16 }}>
          <strong style={{ fontSize: 14 }}>Sales Daily Tasks — team</strong>
          <div style={{ marginTop: 10, overflowX:"auto" }}>
            <table className="agw-table">
              <thead><tr><th>Employee</th><th>Task completion %</th><th>Revenue</th><th>Sales</th><th>Current status</th></tr></thead>
              <tbody>
                {salesOwners.map(owner => {
                  const salesTaskToday_ = salesTaskToday();
                  const snap = userTaskSnapshot(state.salesTaskDefs, salesTaskData, owner.id, salesTaskToday_, salesTaskToday_);
                  return (
                    <tr key={owner.id}>
                      <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{owner.initials}</span>{owner.name}</span></td>
                      <td className="mono" style={{ color: dailyCompletionColor(snap.completionPct), fontWeight:600 }}>{snap.completionPct}%</td>
                      <td className="mono">{money(snap.revenue)}</td>
                      <td className="mono">{money(snap.sales)}</td>
                      <td><Stamp tone={statusTone(snap.overallStatus)}>{snap.overallStatus}</Stamp></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>}

      {chartTab === "charts" && (
        <div className="agw-grid" style={{ gridTemplateColumns: "1fr 1fr", gap:16 }}>
          {["ops_manager","ops_member","pro_head","pro"].includes(role) ? (
            <div className="agw-card">
              <strong style={{ fontSize: 14 }}>Job cards by status</strong>
              <div style={{ marginTop: 16 }}>
                {jobsByStatus.length === 0 ? <Empty icon={ClipboardList} text="No job cards yet." /> : <DonutChart data={jobsByStatus} centerLabel="job cards" />}
              </div>
            </div>
          ) : role === "accounts" ? (
            <>
              <div className="agw-card">
                <strong style={{ fontSize: 14 }}>Invoices by status</strong>
                <div style={{ marginTop: 16 }}>
                  {invoicesByStatus.length === 0 ? <Empty icon={Receipt} text="No invoices yet." /> : <DonutChart data={invoicesByStatus} centerLabel="invoices" />}
                </div>
              </div>
              <div className="agw-card">
                <strong style={{ fontSize: 14 }}>Collections — last 6 months</strong>
                <div style={{ marginTop: 16 }}>
                  <LineChart series={[{ label:"Collected", points: collectedByMonth, color:"var(--brand)" }]} labels={monthLabels} formatY={(n)=>n>=1000?`${Math.round(n/1000)}k`:n} />
                </div>
              </div>
            </>
          ) : role === "hr" ? (
            <div className="agw-card">
              <Empty icon={BarChart3} text="Charts for HR are on the roadmap — check Reports for attendance and leave breakdowns." />
            </div>
          ) : (
            <>
              <div className="agw-card">
                <strong style={{ fontSize: 14 }}>Sales pipeline</strong>
                <div style={{ marginTop: 16 }}>
                  {state.deals.length === 0 ? <Empty icon={Handshake} text="No deals yet." /> : <DonutChart data={dealsByStage} centerLabel="deals" />}
                </div>
              </div>
              <div className="agw-card">
                <strong style={{ fontSize: 14 }}>Job cards by status</strong>
                <div style={{ marginTop: 16 }}>
                  {jobsByStatus.length === 0 ? <Empty icon={ClipboardList} text="No job cards yet." /> : <DonutChart data={jobsByStatus} centerLabel="job cards" />}
                </div>
              </div>
              <div className="agw-card">
                <strong style={{ fontSize: 14 }}>Business volume — last 6 months</strong>
                <div style={{ marginTop: 16 }}>
                  <LineChart series={[{ label:"Business volume", points: volumeByMonth, color:"var(--gold)" }]} labels={monthLabels} formatY={(n)=>n>=1000?`${Math.round(n/1000)}k`:n} />
                </div>
              </div>
              <div className="agw-card">
                <strong style={{ fontSize: 14 }}>Leads by source</strong>
                <div style={{ marginTop: 16 }}>
                  {leadsBySource.length === 0 ? <Empty icon={Users} text="No leads yet." /> : <BarChart data={leadsBySource} />}
                </div>
              </div>
              {isSalesTeamRole && (
                <div className="agw-card" style={{ gridColumn: "1 / -1" }}>
                  <strong style={{ fontSize: 14 }}>{role === "sales_exec" ? "My leads, deals & quotations" : "Sales team — leads, deals & quotations"}</strong>
                  <div style={{ marginTop: 16 }}>
                    {salesPersonRows.length === 0 ? <Empty icon={Users} text="No sales activity in this period yet." /> : <SalesPersonBars rows={salesPersonRows} />}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {chartTab === "formations" && canSeeFormations && (
        <div>
          <div className="agw-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", marginBottom: 20 }}>
            <div className="agw-card"><div className="kpi-label">Total formations</div><div className="kpi-value disp">{formationJobs.length}</div></div>
            {formationStatusCounts.map(s => (
              <div className="agw-card" key={s.label}>
                <div className="kpi-label">{s.label}</div>
                <div className="kpi-value disp" style={{ color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>

          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10, flexWrap:"wrap", gap:8 }}>
            <strong style={{ fontSize:14 }}>Company Formation job cards</strong>
            <label style={{ display:"flex", alignItems:"center", gap:6, fontSize:12.5, color:"var(--ink-soft)", cursor:"pointer" }}>
              <input type="checkbox" checked={showDoneFormations} onChange={e=>setShowDoneFormations(e.target.checked)} />
              Show completed & cancelled
            </label>
          </div>

          {visibleFormationJobs.length === 0 ? (
            <div className="agw-card"><Empty icon={ClipboardList} text={showDoneFormations ? "No Company Formation job cards yet." : "No active Company Formation job cards right now — everything's either not started or done."} /></div>
          ) : (
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {visibleFormationJobs.map(j => (
                <div className="agw-card" key={j.id} style={{ padding:"14px 16px" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:10, marginBottom:12, flexWrap:"wrap" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:10, minWidth:0 }}>
                      <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)" }}>{j.id}</span>
                      <strong style={{ fontSize:13.5, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{j.customer}</strong>
                      <span style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{j.service}</span>
                    </div>
                    <div style={{ display:"flex", alignItems:"center", gap:8, flexShrink:0 }}>
                      <div className="avatars">
                        {j.assignees.length === 0 ? <span className="pill">Unassigned</span> :
                          j.assignees.map(a => <span className="avatar" key={a}>{state.employees.find(t=>t.id===a)?.initials}</span>)}
                      </div>
                      <Stamp tone={statusTone(j.status)}>{j.status}</Stamp>
                    </div>
                  </div>
                  {j.status !== "Cancelled" && (
                    <Rail steps={["Created","Assigned","In Progress","Completed"]} current={j.status === "On Hold" ? "In Progress" : j.status} />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Last on the page, not first — unpaid balances still need visibility, but not ahead of
          everything else regardless of which chart tab is active. */}
      {isSalesTeamRole && followUpCustomers.length > 0 && (
        <div className="agw-card" style={{ marginTop: 20, borderColor: "#EFC3BC", background: "var(--danger-tint)" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 10, flexWrap:"wrap", gap:8 }}>
            <strong style={{ fontSize: 14, color:"var(--danger)" }}><AlertTriangle size={14} style={{verticalAlign:-2, marginRight:6}}/>Balance due — follow up</strong>
            <span className="pill" style={{ color:"var(--danger)", borderColor:"#EFC3BC" }}>{followUpCustomers.length} customer{followUpCustomers.length!==1?"s":""} · {money(followUpCustomers.reduce((a,c)=>a+c.balance,0))}</span>
          </div>
          <div>
            {followUpCustomers.slice(0,8).map(c => (
              <div key={c.customerId || c.name} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid #EFC3BC", cursor: c.customerId ? "pointer" : "default" }}
                onClick={c.customerId ? () => onViewCustomer?.(c.customerId) : undefined}>
                <div>
                  <div style={{ fontSize:13, fontWeight:500 }}>{c.name}</div>
                  <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{c.invoiceCount} invoice{c.invoiceCount!==1?"s":""}{c.nextPaymentDate ? ` · Next payment ${fmtDate(c.nextPaymentDate)}` : ""}</div>
                </div>
                <div className="mono" style={{ fontSize:13.5, fontWeight:600, color:"var(--danger)" }}>{money(c.balance)}</div>
              </div>
            ))}
          </div>
          {followUpCustomers.length > 8 && (
            <button className="btn btn-sm btn-ghost" style={{ marginTop:8 }} onClick={()=>setPage("invoices")}>View all in Invoices <ChevronRight size={14}/></button>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* LEADS                                                                   */
/* ---------------------------------------------------------------------- */

// Admin-tier posts a short "what's new" announcement from the Dashboard — reuses the existing
// notifications/notification_reads system (same bell, same per-user read tracking) rather than a
// parallel changelog table, so it shows up everywhere a notification already does. Audience is
// every role in ROLE_LABEL (see POST /notifications), i.e. the whole company.
function PostUpdateModal({ dispatch, onClose }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await dispatch({ type:"POST_SYSTEM_UPDATE", payload: { title: title.trim(), body: body.trim() } });
      onClose();
    } finally { setSaving(false); }
  };
  return (
    <Modal title="Post an update" sub="Shown to everyone on the Dashboard and in Notifications." onClose={onClose}>
      <div className="field"><label>Title</label><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Office Space renewal tracking added" autoFocus /></div>
      <div className="field"><label>Details (optional)</label><textarea rows={3} value={body} onChange={e=>setBody(e.target.value)} placeholder="A sentence or two on what changed." /></div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!title.trim() || saving} onClick={save}>{saving ? "Posting…" : "Post update"}</button>
      </div>
    </Modal>
  );
}

const LEAD_STATUSES = ["New","Contacted","Follow-up Scheduled","Interested","Not Interested","Qualified","Unqualified","Converted"];

// Extracted out of LeadsPage so it's also reachable from the Dashboard's "Log a lead" quick-add
// (for roles that get lead-creation without the full Leads page) — same form, same POST /leads,
// just a second entry point. editLead=null means "new lead"; otherwise pre-fills for editing.
function LeadFormModal({ state, dispatch, userId, editLead, onClose }) {
  const blankForm = { name:"", company:"", phone:"", email:"", reference:"", source:"Website", service: SERVICES[0] };
  const [form, setForm] = useState(editLead
    ? { name:editLead.name, company:editLead.company, phone:editLead.phone||"", email:editLead.email||"", reference:editLead.reference||"", source:editLead.source, service:editLead.service }
    : blankForm);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const handleSave = async () => {
    setSaving(true);
    setSaveError("");
    try {
      if (editLead) {
        await dispatch({type:"UPDATE_LEAD", id:editLead.id, payload:form});
      } else {
        const result = await dispatch({type:"ADD_LEAD", payload:{...form, owner: userId}});
        if (result?.duplicateOf) {
          alert(`Note: no new customer was created — "${form.company}" matched an existing customer, "${result.duplicateOf}", and the lead was linked to that customer instead. If this is actually a different customer, edit the lead and add something extra to the name (e.g. a surname or company suffix), then save again.`);
        }
      }
      onClose();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={editLead ? `Edit ${editLead.id}` : "New lead"} sub={editLead ? undefined : "Capture an enquiry before it's qualified into a deal."} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Contact name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Full name" /></div>
        <div className="field"><label>Company</label><input value={form.company} onChange={e=>setForm({...form,company:e.target.value})} placeholder="Company name" /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Phone</label><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+974 ..." /></div>
        <div className="field"><label>Email</label><input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="name@company.com" /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Source</label>
          <select value={form.source} onChange={e=>setForm({...form,source:e.target.value})}>
            {["Website","Referral","Walk-in","Campaign","Other"].map(s=><option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="field"><label>Reference (optional)</label><input value={form.reference} onChange={e=>setForm({...form,reference:e.target.value})} placeholder="e.g. Referred by..., reference code" /></div>
      </div>
      <div className="field"><label>Interested service</label>
        <select value={form.service} onChange={e=>setForm({...form,service:e.target.value})}>
          {state.services.map(s=><option key={s}>{s}</option>)}
        </select>
      </div>
      {saveError && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving || !form.name || !form.company} onClick={handleSave}>
          {saving ? "Saving…" : editLead ? "Save changes" : "Add lead"}
        </button>
      </div>
    </Modal>
  );
}

function LeadsPage({ state, dispatch, userId, role, setPage, onViewQuotation, glassTheme }) {
  const [view, setView] = useState("kanban");
  const [draggedLeadId, setDraggedLeadId] = useState(null);
  const [dragOverStatus, setDragOverStatus] = useState(null);
  const [expandedCols, setExpandedCols] = useState({});
  const KANBAN_PAGE_SIZE = 5;
  const [showAdd, setShowAdd] = useState(false);
  const [editLead, setEditLead] = useState(null);
  const [removeLead, setRemoveLead] = useState(null);
  const [convert, setConvert] = useState(null);
  const [enlargedLead, setEnlargedLead] = useState(null);
  const [quoteFor, setQuoteFor] = useState(null);
  const [followFor, setFollowFor] = useState(null);
  const [fuNote, setFuNote] = useState("");
  const [fuStatus, setFuStatus] = useState("Contacted");
  const [fuNext, setFuNext] = useState(daysFromNow(3));

  const [query, setQuery] = useState("");
  const { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range } = usePeriod("all");
  const [ownerFilter, setOwnerFilter] = useState("");
  const canFilterByOwner = role !== "sales_exec";
  const ownedByRole = ["sales_exec"].includes(role) ? state.leads.filter(l => l.owner === userId) : state.leads;
  // A distributed lead's relevant date for "does this belong in my view right now" is when it
  // became mine (assignedAt), not when the Lead Manager originally brought it in — otherwise a
  // lead assigned today but created last month silently vanishes from the assignee's own Leads
  // page behind the default "This Month" filter. Self-added leads have no assignedAt, so they
  // fall back to createdAt exactly as before.
  const periodFiltered = ownedByRole.filter(l => inRange(l.assignedAt || l.createdAt, range));
  const salespeople = [...new Map(periodFiltered.map(l => l.owner).filter(Boolean).map(id => [id, state.employees.find(e => e.id === id)]).filter(([,e]) => e)).values()];
  const ownerFiltered = ownerFilter ? periodFiltered.filter(l => l.owner === ownerFilter) : periodFiltered;
  const owned = ownerFiltered.filter(l => {
    const haystack = [l.name, l.company, l.email, l.phone, l.id, l.reference].filter(Boolean).join(" ").toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });
  const pg = usePagination(owned);
  const isAdmin = ADMIN_LIKE.includes(role);
  // Same pool AssignLeadModal (Lead Assignment Manager) draws from — any active, non-management
  // employee is a valid lead owner, not just sales-tagged roles.
  const assignableEmployees = state.employees.filter(isAssignable);

  const openFollowUp = (l) => { setFollowFor(l); setFuNote(""); setFuStatus(l.status); setFuNext(l.nextFollowUp || daysFromNow(3)); };
  const openEdit = (l) => setEditLead(l);

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
          <button className={`tab ${view==="kanban"?"active":""}`} onClick={()=>setView("kanban")}>Kanban</button>
          <button className={`tab ${view==="table"?"active":""}`} onClick={()=>setView("table")}>Table</button>
          <button className={`tab ${view==="card"?"active":""}`} onClick={()=>setView("card")}>Card</button>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
          <PeriodFilter period={period} setPeriod={setPeriod} customFrom={customFrom} setCustomFrom={setCustomFrom} customTo={customTo} setCustomTo={setCustomTo} />
          {canFilterByOwner && (
            <select value={ownerFilter} onChange={e=>setOwnerFilter(e.target.value)}
              style={{ fontSize:13, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", background:"var(--surface)" }}>
              <option value="">All salespeople</option>
              <option value={userId}>My leads</option>
              {salespeople.filter(e=>e.id!==userId).map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          )}
          <div style={{ position:"relative", maxWidth: 260 }}>
            <Search size={15} style={{ position:"absolute", left:12, top:9, color:"var(--ink-soft)" }} />
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search leads"
              style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"7px 12px 7px 34px", fontSize:13, background:"var(--surface)" }} />
          </div>
          <button className="btn btn-sm" onClick={()=>exportCSV("leads.csv",
            ["Lead ID","Created","Name","Email","Phone","Company","Service","Lead Type","Source","Reference","Owner","Status","Next Follow-up"],
            owned.map(l=>[l.id, l.createdAt, l.name, l.email||"", l.phone||"", l.company, l.service, leadOrigin(l), l.source, l.reference||"", state.employees.find(t=>t.id===l.owner)?.name||"", l.status, l.nextFollowUp||""]))}>
            <Download size={13}/> Export
          </button>
          {role !== "viewer" && <button className="btn btn-primary" onClick={()=>setShowAdd(true)}><Plus size={15}/> New lead</button>}
        </div>
      </div>

      {view === "table" && (
      <div className="agw-card" style={{ padding: 0 }}>
        {owned.length === 0 ? <Empty icon={Users} text="No leads yet. Add your first enquiry." /> : (
        <div style={{ overflowX: "auto" }}>
        <table className="agw-table" style={{ minWidth: 1120 }}>
          <thead><tr><th>#</th><th>Lead</th><th>Email</th><th>Phone</th><th>Created</th><th>Company</th><th>Service</th><th>Lead type</th><th>Source</th><th>Reference</th><th>Owner</th><th>Status</th><th>Next follow-up</th><th></th></tr></thead>
          <tbody>
            {pg.pageRows.map((l, i) => (
              <tr key={l.id} style={l.status === "Converted" ? { background: "var(--success-tint)" } : undefined}>
                <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{pg.start + i + 1}</td>
                <td>{l.name}
                  <div className="mono" style={{fontSize:11,color:"var(--ink-soft)"}}>{l.id}</div>
                </td>
                <td style={{fontSize:12}}>{l.email || "—"}</td>
                <td className="mono" style={{fontSize:12}}>{l.phone || "—"}</td>
                <td className="mono" style={{fontSize:12}}>{fmtDate(l.createdAt)}</td>
                <td>{l.company}</td>
                <td style={{maxWidth:180}}>{l.service}</td>
                <td><Stamp tone={originTone(leadOrigin(l))}>{leadOrigin(l)}</Stamp></td>
                <td><span className="pill">{l.source}</span></td>
                <td style={{fontSize:12,color:"var(--ink-soft)",maxWidth:140}}>{l.reference || "—"}</td>
                <td onClick={e=>e.stopPropagation()}>
                  {isAdmin ? (
                    <select value={l.owner || ""} onChange={e=>dispatch({type:"ASSIGN_LEAD", id:l.id, userId:e.target.value})}
                      style={{ fontSize:12, border:"1px solid var(--hair)", borderRadius:10, padding:"4px 8px", background:"var(--page)" }}>
                      {!l.owner && <option value="">— Unassigned —</option>}
                      {assignableEmployees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  ) : (state.employees.find(t=>t.id===l.owner)?.name || "—")}
                </td>
                <td onClick={e=>e.stopPropagation()}>
                  <select value={l.status} onChange={e=>dispatch({type:"SET_LEAD_STATUS", id:l.id, status:e.target.value})}
                    style={{ fontSize:12, border:"1px solid var(--hair)", borderRadius:20, padding:"4px 8px", background:"var(--page)" }}>
                    {LEAD_STATUSES.map(s=><option key={s}>{s}</option>)}
                  </select>
                </td>
                <td className="mono" style={{fontSize:12}}>{fmtDateDMY(l.nextFollowUp)}</td>
                <td style={{ display:"flex", gap:6, alignItems:"center", flexWrap:"wrap", minWidth:200 }}>
                  <button className="btn btn-sm" onClick={()=>openFollowUp(l)}>Log follow-up</button>
                  {l.status !== "Unqualified" && !state.deals.find(d=>d.leadId===l.id) &&
                    <button className="btn btn-sm" onClick={()=>setConvert(l)}>Convert</button>}
                  <RowActions onEdit={()=>openEdit(l)} onRemove={()=>setRemoveLead(l)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>)}
        <PaginationBar {...pg} />
      </div>
      )}

      {view === "kanban" && (
        <div className="board" style={{ gridTemplateColumns: `repeat(${LEAD_STATUSES.length}, minmax(210px,1fr))` }}>
          {LEAD_STATUSES.map(status => {
            const colLeads = owned.filter(l => l.status === status);
            const isExpanded = !!expandedCols[status];
            const shownLeads = isExpanded ? colLeads : colLeads.slice(0, KANBAN_PAGE_SIZE);
            return (
            <div className={`board-col ${dragOverStatus===status ? "drag-over" : ""}`} key={status}
              style={dragOverStatus===status ? undefined : { background: statusColumnTint(status) || undefined }}
              onDragOver={(e)=>{ e.preventDefault(); if (dragOverStatus!==status) setDragOverStatus(status); }}
              onDragLeave={()=>setDragOverStatus(prev => prev===status ? null : prev)}
              onDrop={(e)=>{ e.preventDefault(); if (draggedLeadId) dispatch({type:"SET_LEAD_STATUS", id:draggedLeadId, status}); setDraggedLeadId(null); setDragOverStatus(null); }}>
              <h4>{status}<span className="pill">{colLeads.length}</span></h4>
              {shownLeads.map(l => (
                <div className={`job-card ${draggedLeadId===l.id ? "dragging" : ""}`} key={l.id} draggable
                  style={{ borderColor: statusCardBorder(l.status) || undefined }}
                  onDragStart={(e)=>{ setDraggedLeadId(l.id); e.dataTransfer.effectAllowed = "move"; }}
                  onDragEnd={()=>{ setDraggedLeadId(null); setDragOverStatus(null); }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                    <h5 style={{ margin:0 }}>{l.company}</h5>
                    <div style={{ display:"flex", alignItems:"center", gap:2 }}>
                      <button className="btn btn-sm btn-ghost" style={{ padding:4 }} title="Enlarge" onClick={(e)=>{ e.stopPropagation(); setEnlargedLead(l); }}><Maximize2 size={13}/></button>
                      <RowActions onEdit={()=>openEdit(l)} onRemove={()=>setRemoveLead(l)} />
                    </div>
                  </div>
                  <div className="meta" style={{ marginBottom: 2, display:"-webkit-box", WebkitLineClamp:5, WebkitBoxOrient:"vertical", overflow:"hidden" }}>{l.name}{l.email && <> · {l.email}</>}{l.phone && <> · {l.phone}</>}</div>
                  <div className="meta">{l.service}</div>
                  <div style={{ fontSize:11, color:"var(--ink-soft)", marginTop:2 }}>Created {fmtDate(l.createdAt)}</div>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:6 }}>
                    <span className="pill">{l.source}</span>
                    <span className="pill">{state.employees.find(t=>t.id===l.owner)?.initials}</span>
                  </div>
                  {l.nextFollowUp && <div style={{ fontSize:11, color:"var(--ink-soft)", marginTop:6 }}>Next follow-up: <span className="mono">{fmtDateDMY(l.nextFollowUp)}</span></div>}
                  <select value={l.status} onChange={e=>dispatch({type:"SET_LEAD_STATUS", id:l.id, status:e.target.value})}
                    style={{ width:"100%", marginTop:8, fontSize:12, border:"1px solid var(--hair)", borderRadius:10, padding:"5px 8px", background:"var(--surface)" }}>
                    {LEAD_STATUSES.map(s=><option key={s}>{s}</option>)}
                  </select>
                  <div style={{ display:"flex", gap:6, marginTop:8 }}>
                    <button className="btn btn-sm" style={{ flex:1 }} onClick={()=>openFollowUp(l)}>Log follow-up</button>
                    {l.status !== "Unqualified" && !state.deals.find(d=>d.leadId===l.id) &&
                      <button className="btn btn-sm" style={{ flex:1 }} onClick={()=>setConvert(l)}>Convert</button>}
                  </div>
                </div>
              ))}
              {colLeads.length===0 && <div style={{fontSize:12,color:"var(--ink-soft)",padding:"6px 6px"}}>No leads</div>}
              {colLeads.length > KANBAN_PAGE_SIZE && (
                <button className="btn btn-sm btn-ghost" style={{width:"100%",marginTop:4}}
                  onClick={()=>setExpandedCols(prev=>({...prev,[status]:!prev[status]}))}>
                  {isExpanded ? "Show less" : `Show ${colLeads.length - KANBAN_PAGE_SIZE} more`}
                </button>
              )}
            </div>
            );
          })}
        </div>
      )}

      {view === "card" && (
        <div>
          {owned.length === 0 ? <Empty icon={Users} text="No leads yet. Add your first enquiry." /> : (
          <div className="agw-grid" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
            {pg.pageRows.map(l => (
              // The whole card opens the follow-up log (with its full history) — the fastest path
              // to "what's the story on this lead" — while every interactive control inside stops
              // propagation so picking an owner/status or hitting a button doesn't also open it.
              <div className="agw-card" key={l.id} style={{ cursor:"pointer" }} onClick={()=>openFollowUp(l)}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                  <div>
                    <strong style={{ fontSize:14.5 }}>{l.name}</strong>
                    <span className="mono" style={{ fontSize:11, color:"var(--ink-soft)", marginLeft:6 }}>{l.id}</span>
                    <div style={{ fontSize:12.5, color:"var(--ink-soft)", marginTop:2 }}>{l.company}</div>
                  </div>
                  <RowActions onEdit={()=>openEdit(l)} onRemove={()=>setRemoveLead(l)} />
                </div>

                <div style={{ marginTop:10, display:"flex", flexDirection:"column", gap:5 }}>
                  <div style={{ fontSize:13, display:"flex", alignItems:"center", gap:7 }}>
                    <Mail size={13} style={{ color:"var(--ink-soft)", flexShrink:0 }}/> {l.email || "—"}
                  </div>
                  <div style={{ fontSize:13, display:"flex", alignItems:"center", gap:7 }}>
                    <Phone size={13} style={{ color:"var(--ink-soft)", flexShrink:0 }}/> {l.phone || "—"}
                  </div>
                </div>

                <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginTop:10 }}>
                  <Stamp tone={originTone(leadOrigin(l))}>{leadOrigin(l)}</Stamp>
                  <span className="pill">{l.source}</span>
                  <span className="pill">{l.service}</span>
                </div>

                <div className="row2" style={{ marginTop:10 }}>
                  <div>
                    <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Owner</div>
                    <div style={{ marginTop:3 }} onClick={e=>e.stopPropagation()}>
                      {isAdmin ? (
                        <select value={l.owner || ""} onChange={e=>dispatch({type:"ASSIGN_LEAD", id:l.id, userId:e.target.value})}
                          style={{ width:"100%", fontSize:12, border:"1px solid var(--hair)", borderRadius:10, padding:"4px 8px", background:"var(--page)" }}>
                          {!l.owner && <option value="">— Unassigned —</option>}
                          {assignableEmployees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
                        </select>
                      ) : <span style={{ fontSize:13 }}>{state.employees.find(t=>t.id===l.owner)?.name || "—"}</span>}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Status</div>
                    <div style={{ marginTop:3 }} onClick={e=>e.stopPropagation()}>
                      <select value={l.status} onChange={e=>dispatch({type:"SET_LEAD_STATUS", id:l.id, status:e.target.value})}
                        style={{ width:"100%", fontSize:12, border:"1px solid var(--hair)", borderRadius:20, padding:"4px 8px", background:"var(--page)" }}>
                        {LEAD_STATUSES.map(s=><option key={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                {l.nextFollowUp && <div style={{ fontSize:12, color:"var(--ink-soft)", marginTop:10 }}>Next follow-up: <span className="mono">{fmtDateDMY(l.nextFollowUp)}</span></div>}

                {(() => {
                  // Most recent follow-up's comment, shown right on the card — otherwise the only
                  // way to see what was actually said on the last call is to open the modal first.
                  const latest = (l.followUps || []).slice().sort((a,b)=>new Date(b.at)-new Date(a.at))[0];
                  return latest?.note && (
                    <div style={{ fontSize:12, marginTop:8, padding:"6px 8px", background:"var(--page)", borderRadius:8 }}>
                      <span style={{ color:"var(--ink-soft)" }}>Last comment: </span>{latest.note}
                    </div>
                  );
                })()}

                <div style={{ display:"flex", gap:8, marginTop:10 }} onClick={e=>e.stopPropagation()}>
                  <button className="btn btn-sm" style={{ flex:1 }} onClick={()=>openFollowUp(l)}>Log follow-up</button>
                  {l.status !== "Unqualified" && !state.deals.find(d=>d.leadId===l.id) &&
                    <button className="btn btn-sm" style={{ flex:1 }} onClick={()=>setConvert(l)}>Convert</button>}
                </div>
              </div>
            ))}
          </div>)}
          <PaginationBar {...pg} />
        </div>
      )}

      {removeLead && <ConfirmModal title={`Remove lead ${removeLead.id}?`} body={`${removeLead.company} — ${removeLead.name}. This can't be undone.`} onConfirm={()=>dispatch({type:"DELETE_LEAD", id:removeLead.id})} onClose={()=>setRemoveLead(null)} />}

      {enlargedLead && (() => { const l = enlargedLead; return (
        <Modal title={l.company} sub={l.id} onClose={()=>setEnlargedLead(null)} width={460}>
          <div style={{ fontSize:14 }}>{l.name}{l.email && <> · {l.email}</>}{l.phone && <> · {l.phone}</>}</div>
          <div style={{ fontSize:13, color:"var(--ink-soft)", marginTop:4 }}>{l.service}</div>
          <div style={{ fontSize:11, color:"var(--ink-soft)", marginTop:6 }}>Created {fmtDate(l.createdAt)}</div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:10 }}>
            <span className="pill">{l.source}</span>
            <span className="pill">{state.employees.find(t=>t.id===l.owner)?.initials}</span>
          </div>
          {l.nextFollowUp && <div style={{ fontSize:12, color:"var(--ink-soft)", marginTop:10 }}>Next follow-up: <span className="mono">{fmtDateDMY(l.nextFollowUp)}</span></div>}
          <select value={l.status} onChange={e=>dispatch({type:"SET_LEAD_STATUS", id:l.id, status:e.target.value})}
            style={{ width:"100%", marginTop:10, fontSize:13, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", background:"var(--surface)" }}>
            {LEAD_STATUSES.map(s=><option key={s}>{s}</option>)}
          </select>
          <div style={{ display:"flex", gap:8, marginTop:10 }}>
            <button className="btn btn-sm" style={{ flex:1 }} onClick={()=>{ setEnlargedLead(null); openFollowUp(l); }}>Log follow-up</button>
            {l.status !== "Unqualified" && !state.deals.find(d=>d.leadId===l.id) &&
              <button className="btn btn-sm" style={{ flex:1 }} onClick={()=>{ setEnlargedLead(null); setConvert(l); }}>Convert</button>}
          </div>
        </Modal>
      ); })()}

      {followFor && (
        <Modal title={`Log follow-up — ${followFor.id}`} sub={`${followFor.company} · ${followFor.name}`} onClose={()=>setFollowFor(null)}>
          {followFor.followUps && followFor.followUps.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize:11.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".04em", marginBottom:6 }}>Previous follow-ups</div>
              {followFor.followUps.map(f => (
                <div key={f.id} style={{ fontSize:12.5, padding:"10px 12px", marginBottom:8, background:"var(--page)", border:"1px solid var(--hair)", borderRadius:10 }}>
                  <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                    <span className="pill">{f.outcome}</span>
                    <span style={{ color:"var(--ink-soft)", fontSize:11.5 }}>{fmtDateDMY(f.at)}</span>
                  </div>
                  {f.note && <div style={{ marginTop:4 }}>{f.note}</div>}
                </div>
              ))}
            </div>
          )}
          <div className="field"><label>Outcome</label>
            <select value={fuStatus} onChange={e=>setFuStatus(e.target.value)}>
              {LEAD_STATUSES.map(s=><option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="field"><label>Comments</label><textarea rows={3} value={fuNote} onChange={e=>setFuNote(e.target.value)} placeholder="What happened on this call or visit..." /></div>
          <div className="field"><label>Next follow-up date</label><input type="date" value={fuNext} onChange={e=>setFuNext(e.target.value)} /></div>
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
            <button className="btn" onClick={()=>setFollowFor(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={()=>{ dispatch({type:"LOG_FOLLOWUP", id:followFor.id, note:fuNote, status:fuStatus, nextFollowUp:fuNext}); setFollowFor(null); }}>Save follow-up</button>
          </div>
        </Modal>
      )}

      {(showAdd || editLead) && (
        <LeadFormModal state={state} dispatch={dispatch} userId={userId} editLead={editLead}
          onClose={()=>{ setShowAdd(false); setEditLead(null); }} />
      )}

      {convert && (
        <Modal title={`Convert ${convert.id} to a deal`} sub={`${convert.company} — ${convert.service}`} onClose={()=>setConvert(null)}>
          <div className="side-note" style={{ marginTop:0 }}>The deal's value will reflect its actual quotation once one is created — there's nothing to estimate up front.</div>
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
            <button className="btn" onClick={()=>setConvert(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={async ()=>{
              const r = await dispatch({type:"CONVERT_LEAD_TO_DEAL", id:convert.id});
              setQuoteFor({ id: r?.dealId, customer: convert.company, service: convert.service, owner: convert.owner });
              setConvert(null);
            }}>Create deal</button>
          </div>
        </Modal>
      )}
      {quoteFor && <QuoteBuilderModal dealId={quoteFor.id} customerName={quoteFor.customer} defaultService={quoteFor.service} services={state.services} itemCatalog={state.itemCatalog} dispatch={dispatch} templates={state.quotationTemplates} subscriptionPlans={state.subscriptionPlans} subscriptions={state.subscriptions} role={role} employees={state.employees} defaultOwner={quoteFor.owner} onClose={()=>setQuoteFor(null)}
        onCreated={(id)=>{ onViewQuotation(id, true); setPage("quotations"); }} />}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* DEALS                                                                   */
/* ---------------------------------------------------------------------- */

function DealsPage({ state, dispatch, setPage, onViewQuotation, role, userId, glassTheme }) {
  const [view, setView] = useState("kanban");
  const viewQuotationFor = (d) => { onViewQuotation(state.quotations.find(q=>q.dealId===d.id)?.id); setPage("quotations"); };
  // Highlights the row just created via "New deal" — local to this page since creation and
  // display both happen here, unlike the cross-page highlightQuotationId pattern below.
  const [highlightDealId, setHighlightDealId] = useState(null);
  useEffect(() => {
    if (!highlightDealId) return;
    const el = document.getElementById(`deal-row-${highlightDealId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightDealId]);
  const dealHighlightStyle = (d) => d.id === highlightDealId ? { background:"var(--gold-tint)", boxShadow:"inset 3px 0 0 var(--gold)" } : undefined;
  const [quoteFor, setQuoteFor] = useState(null);
  const [editDeal, setEditDeal] = useState(null);
  const [removeDeal, setRemoveDeal] = useState(null);
  const [newDeal, setNewDeal] = useState(false);
  const [draggedDealId, setDraggedDealId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);
  const stages = ["Open","Quotation Sent","Won","Lost"];
  const [query, setQuery] = useState("");
  const { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range } = usePeriod("all");
  const [ownerFilter, setOwnerFilter] = useState("");
  const periodFiltered = state.deals.filter(d => inRange(d.createdAt, range));
  const salespeople = [...new Map(periodFiltered.map(d => d.owner).filter(Boolean).map(id => [id, state.employees.find(e => e.id === id)]).filter(([,e]) => e)).values()];
  const ownerFiltered = ownerFilter ? periodFiltered.filter(d => d.owner === ownerFilter) : periodFiltered;
  const deals = ownerFiltered.filter(d => {
    const haystack = [d.customer, d.id, d.service].filter(Boolean).join(" ").toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });
  const pg = usePagination(deals);
  const isAdmin = ADMIN_LIKE.includes(role);
  const assignableEmployees = state.employees.filter(isAssignable);

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
          <button className={`tab ${view==="kanban"?"active":""}`} onClick={()=>setView("kanban")}>Kanban</button>
          <button className={`tab ${view==="table"?"active":""}`} onClick={()=>setView("table")}>Table</button>
          <button className={`tab ${view==="card"?"active":""}`} onClick={()=>setView("card")}>Card</button>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
          <PeriodFilter period={period} setPeriod={setPeriod} customFrom={customFrom} setCustomFrom={setCustomFrom} customTo={customTo} setCustomTo={setCustomTo} />
          <select value={ownerFilter} onChange={e=>setOwnerFilter(e.target.value)}
            style={{ fontSize:13, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", background:"var(--surface)" }}>
            <option value="">All salespeople</option>
            <option value={userId}>My deals</option>
            {salespeople.filter(e=>e.id!==userId).map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <div style={{ position:"relative", maxWidth: 260 }}>
            <Search size={15} style={{ position:"absolute", left:12, top:9, color:"var(--ink-soft)" }} />
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search deals"
              style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"7px 12px 7px 34px", fontSize:13, background:"var(--surface)" }} />
          </div>
          <button className="btn btn-sm" onClick={()=>exportCSV("deals.csv",
            ["Deal ID","Created","Customer","Service","Value","Lead Type","Owner","Stage","Expected Close"],
            deals.map(d=>[d.id, d.createdAt, d.customer, d.service, d.value, dealOrigin(state, d), state.employees.find(t=>t.id===d.owner)?.name||"", d.stage, d.expectedClose]))}>
            <Download size={13}/> Export
          </button>
          {role !== "viewer" && <button className="btn btn-primary" onClick={()=>setNewDeal(true)}><Plus size={15}/> New deal</button>}
        </div>
      </div>

      {view === "table" && (
        <div className="agw-card" style={{ padding: 0 }}>
          {deals.length === 0 ? <Empty icon={Handshake} text="No deals yet. Convert a lead to get started." /> : (
          <div style={{ overflowX:"auto" }}>
          <table className="agw-table" style={{ minWidth: 720 }}>
            <thead><tr><th>#</th><th>Customer</th><th>Created</th><th>Service</th><th>Value</th><th>Lead type</th><th>Owner</th><th>Stage</th><th>Expected close</th><th></th></tr></thead>
            <tbody>
              {pg.pageRows.map((d, i) => (
                <tr key={d.id} id={`deal-row-${d.id}`} onClick={()=>{ if (highlightDealId===d.id) setHighlightDealId(null); }}
                  style={dealHighlightStyle(d) || (d.stage === "Won" ? { background: "var(--success-tint)" } : undefined)}>
                  <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{pg.start + i + 1}</td>
                  <td>{d.customer}<div className="mono" style={{fontSize:11,color:"var(--ink-soft)"}}>{d.id}</div></td>
                  <td className="mono" style={{fontSize:12}}>{fmtDate(d.createdAt)}</td>
                  <td style={{maxWidth:200}}>{d.service}</td>
                  <td className="mono">{money(d.value)}</td>
                  <td><Stamp tone={originTone(dealOrigin(state, d))}>{dealOrigin(state, d)}</Stamp></td>
                  <td onClick={e=>e.stopPropagation()}>
                    {isAdmin ? (
                      <select value={d.owner || ""} onChange={e=>dispatch({type:"UPDATE_DEAL", id:d.id, payload:{owner:e.target.value}})}
                        style={{ fontSize:12, border:"1px solid var(--hair)", borderRadius:10, padding:"4px 8px", background:"var(--page)" }}>
                        {!d.owner && <option value="">— Unassigned —</option>}
                        {assignableEmployees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
                      </select>
                    ) : (state.employees.find(t=>t.id===d.owner)?.name || "—")}
                  </td>
                  <td onClick={e=>e.stopPropagation()}>
                    <select value={d.stage} onChange={e=>dispatch({type:"UPDATE_DEAL", id:d.id, payload:{stage:e.target.value}})}
                      style={{ fontSize:12, border:"1px solid var(--hair)", borderRadius:20, padding:"4px 8px", background:"var(--page)" }}>
                      {stages.map(s=><option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="mono" style={{fontSize:12}}>{fmtDate(d.expectedClose)}</td>
                  <td style={{ display:"flex", gap:6, alignItems:"center", flexWrap:"wrap" }}>
                    {d.stage === "Open" && !state.quotations.find(q=>q.dealId===d.id) &&
                      <button className="btn btn-sm" onClick={()=>setQuoteFor(d)}>Create quotation</button>}
                    {state.quotations.find(q=>q.dealId===d.id) &&
                      <button className="btn btn-sm btn-ghost" onClick={()=>viewQuotationFor(d)}>View quotation</button>}
                    <RowActions onEdit={()=>setEditDeal(d)} onRemove={()=>setRemoveDeal(d)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>)}
          <PaginationBar {...pg} />
        </div>
      )}

      {view === "kanban" && (
      <div className="board" style={{ gridTemplateColumns: "repeat(4, minmax(210px,1fr))" }}>
        {stages.map(stage => (
          <div className={`board-col ${dragOverStage===stage ? "drag-over" : ""}`} key={stage}
            style={dragOverStage===stage ? undefined : { background: statusColumnTint(stage) || undefined }}
            onDragOver={(e)=>{ e.preventDefault(); if (dragOverStage!==stage) setDragOverStage(stage); }}
            onDragLeave={()=>setDragOverStage(prev => prev===stage ? null : prev)}
            onDrop={(e)=>{ e.preventDefault(); if (draggedDealId) dispatch({type:"UPDATE_DEAL", id:draggedDealId, payload:{stage}}); setDraggedDealId(null); setDragOverStage(null); }}>
            <h4>{stage}<span className="pill">{deals.filter(d=>d.stage===stage).length}</span></h4>
            {deals.filter(d => d.stage === stage).map(d => (
              <div className={`job-card ${draggedDealId===d.id ? "dragging" : ""}`} key={d.id} id={`deal-row-${d.id}`} draggable
                style={{ borderColor: statusCardBorder(d.stage) || undefined, ...(dealHighlightStyle(d) || {}) }}
                onClick={()=>{ if (highlightDealId===d.id) setHighlightDealId(null); }}
                onDragStart={(e)=>{ setDraggedDealId(d.id); e.dataTransfer.effectAllowed = "move"; }}
                onDragEnd={()=>{ setDraggedDealId(null); setDragOverStage(null); }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                  <h5 style={{ margin:0 }}>{d.customer}</h5>
                  <RowActions onEdit={()=>setEditDeal(d)} onRemove={()=>setRemoveDeal(d)} />
                </div>
                <div className="meta">{d.service}</div>
                <div style={{ fontSize:11, color:"var(--ink-soft)", marginBottom:4 }}>Created {fmtDate(d.createdAt)}</div>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <strong className="mono" style={{fontSize:13}}>{money(d.value)}</strong>
                  <span className="pill">{state.employees.find(t=>t.id===d.owner)?.initials}</span>
                </div>
                {stage === "Open" && !state.quotations.find(q=>q.dealId===d.id) &&
                  <button className="btn btn-sm" style={{marginTop:8, width:"100%"}} onClick={()=>setQuoteFor(d)}>Create quotation</button>}
                {state.quotations.find(q=>q.dealId===d.id) &&
                  <button className="btn btn-sm btn-ghost" style={{marginTop:8, width:"100%"}} onClick={()=>viewQuotationFor(d)}>View quotation <ChevronRight size={13}/></button>}
              </div>
            ))}
            {deals.filter(d=>d.stage===stage).length===0 && <div style={{fontSize:12,color:"var(--ink-soft)",padding:"6px 6px"}}>No deals</div>}
          </div>
        ))}
      </div>
      )}

      {view === "card" && (
        <div>
          {deals.length === 0 ? <Empty icon={Handshake} text="No deals yet. Convert a lead to get started." /> : (
          <div className="agw-grid" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
            {pg.pageRows.map(d => {
              // Deals only store the customer's name, not their contact details — those live on
              // the linked Customer profile, looked up by id (or by name for older deals from
              // before customer_id existed).
              const customer = (d.customerId ? state.customers.find(c=>c.id===d.customerId) : null) || state.customers.find(c=>c.name===d.customer);
              return (
              <div className="agw-card" key={d.id} id={`deal-row-${d.id}`} style={dealHighlightStyle(d)}
                onClick={()=>{ if (highlightDealId===d.id) setHighlightDealId(null); }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                  <div>
                    <strong style={{ fontSize:14.5 }}>{d.customer}</strong>
                    <span className="mono" style={{ fontSize:11, color:"var(--ink-soft)", marginLeft:6 }}>{d.id}</span>
                    <div style={{ fontSize:12.5, color:"var(--ink-soft)", marginTop:2 }}>{d.service}</div>
                  </div>
                  <RowActions onEdit={()=>setEditDeal(d)} onRemove={()=>setRemoveDeal(d)} />
                </div>

                <div style={{ marginTop:10, display:"flex", flexDirection:"column", gap:5 }}>
                  <div style={{ fontSize:13, display:"flex", alignItems:"center", gap:7 }}>
                    <Mail size={13} style={{ color:"var(--ink-soft)", flexShrink:0 }}/> {customer?.email || "—"}
                  </div>
                  <div style={{ fontSize:13, display:"flex", alignItems:"center", gap:7 }}>
                    <Phone size={13} style={{ color:"var(--ink-soft)", flexShrink:0 }}/> {customer?.phone || "—"}
                  </div>
                </div>

                <div style={{ display:"flex", gap:6, flexWrap:"wrap", alignItems:"center", marginTop:10 }}>
                  <Stamp tone={originTone(dealOrigin(state, d))}>{dealOrigin(state, d)}</Stamp>
                  <strong className="mono" style={{fontSize:13.5}}>{money(d.value)}</strong>
                </div>

                <div className="row2" style={{ marginTop:10 }}>
                  <div>
                    <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Owner</div>
                    <div style={{ marginTop:3 }}>
                      {isAdmin ? (
                        <select value={d.owner || ""} onChange={e=>dispatch({type:"UPDATE_DEAL", id:d.id, payload:{owner:e.target.value}})}
                          style={{ width:"100%", fontSize:12, border:"1px solid var(--hair)", borderRadius:10, padding:"4px 8px", background:"var(--page)" }}>
                          {!d.owner && <option value="">— Unassigned —</option>}
                          {assignableEmployees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
                        </select>
                      ) : <span style={{ fontSize:13 }}>{state.employees.find(t=>t.id===d.owner)?.name || "—"}</span>}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Stage</div>
                    <div style={{ marginTop:3 }}>
                      <select value={d.stage} onChange={e=>dispatch({type:"UPDATE_DEAL", id:d.id, payload:{stage:e.target.value}})}
                        style={{ width:"100%", fontSize:12, border:"1px solid var(--hair)", borderRadius:20, padding:"4px 8px", background:"var(--page)" }}>
                        {stages.map(s=><option key={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                <div style={{ fontSize:12, color:"var(--ink-soft)", marginTop:10 }}>Expected close: <span className="mono">{fmtDate(d.expectedClose)}</span></div>

                <div style={{ display:"flex", gap:8, marginTop:10 }}>
                  {d.stage === "Open" && !state.quotations.find(q=>q.dealId===d.id) &&
                    <button className="btn btn-sm" style={{ flex:1 }} onClick={()=>setQuoteFor(d)}>Create quotation</button>}
                  {state.quotations.find(q=>q.dealId===d.id) &&
                    <button className="btn btn-sm btn-ghost" style={{ flex:1 }} onClick={()=>viewQuotationFor(d)}>View quotation</button>}
                </div>
              </div>
              );
            })}
          </div>)}
          <PaginationBar {...pg} />
        </div>
      )}

      {quoteFor && <QuoteBuilderModal dealId={quoteFor.id} customerName={quoteFor.customer} defaultService={quoteFor.service} services={state.services} itemCatalog={state.itemCatalog} dispatch={dispatch} templates={state.quotationTemplates} subscriptionPlans={state.subscriptionPlans} subscriptions={state.subscriptions} role={role} employees={state.employees} defaultOwner={quoteFor.owner} onClose={()=>setQuoteFor(null)}
        onCreated={(id)=>{ onViewQuotation(id, true); setPage("quotations"); }} />}
      {editDeal && <EditDealModal deal={editDeal} state={state} dispatch={dispatch} onClose={()=>setEditDeal(null)} />}
      {removeDeal && <ConfirmModal title={`Remove deal ${removeDeal.id}?`} body={`${removeDeal.customer} — ${money(removeDeal.value)}. This can't be undone.`} onConfirm={()=>dispatch({type:"DELETE_DEAL", id:removeDeal.id})} onClose={()=>setRemoveDeal(null)} />}
      {newDeal && <NewDealModal state={state} dispatch={dispatch} userId={userId} onClose={()=>setNewDeal(false)} onCreated={(deal)=>{ setHighlightDealId(deal.id); setQuoteFor(deal); }} />}
    </div>
  );
}

// Deals normally come from converting a Lead — this is the direct path for a customer who's
// already in the system and doesn't need to go through the lead pipeline again.
function NewDealModal({ state, dispatch, userId, initialCustomer=null, onClose, onCreated }) {
  const [form, setForm] = useState({ customer: initialCustomer || "", service: state.services[0] || "", expectedClose: daysFromNow(21) });
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setSaveError("");
    try {
      const r = await dispatch({ type:"ADD_DEAL", payload: { ...form, owner: userId, stage: "Open" } });
      if (r?.duplicateOf) {
        alert(`Note: no new customer was created — "${form.customer}" matched an existing customer, "${r.duplicateOf}", and the deal was linked to that customer instead. If this is actually a different customer, edit the deal and add something extra to the name (e.g. a surname or company suffix), then save again.`);
      }
      onCreated?.({ id: r?.id, customer: form.customer, service: form.service, owner: userId });
      onClose();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="New deal" sub="For a customer already in the system — no need to go through a lead first." onClose={onClose}>
      <div className="field"><label>Customer</label>
        <input list="new-deal-customer-options" value={form.customer} onChange={e=>setForm({...form,customer:e.target.value})} placeholder="Type or pick a customer" autoFocus={!initialCustomer} disabled={!!initialCustomer} />
        <datalist id="new-deal-customer-options">{state.customers.map(c=><option key={c.id} value={c.name} />)}</datalist>
      </div>
      <div className="row2">
        <div className="field"><label>Service</label>
          <select value={form.service} onChange={e=>setForm({...form,service:e.target.value})}>
            {state.services.map(s=><option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="field"><label>Expected close date</label><input type="date" value={form.expectedClose} onChange={e=>setForm({...form,expectedClose:e.target.value})} /></div>
      </div>
      <div className="side-note" style={{ marginTop:0 }}>This deal's value will reflect its actual quotation once one is created — there's nothing to estimate up front.</div>
      {saveError && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving || !state.customers.some(c=>c.name===form.customer)} onClick={handleSave}>{saving ? "Saving…" : "Create deal"}</button>
      </div>
    </Modal>
  );
}

function EditDealModal({ deal: d, state, dispatch, onClose }) {
  const [form, setForm] = useState({ customer: d.customer, service: d.service, stage: d.stage, expectedClose: d.expectedClose });
  return (
    <Modal title={`Edit ${d.id}`} onClose={onClose}>
      <div className="field"><label>Customer</label><input value={form.customer} onChange={e=>setForm({...form,customer:e.target.value})} /></div>
      <div className="row2">
        <div className="field"><label>Service</label>
          <select value={form.service} onChange={e=>setForm({...form,service:e.target.value})}>
            {state.services.map(s=><option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="field"><label>Value (QAR)</label><input value={money(d.value)} disabled title="Reflects this deal's latest quotation — not editable here" /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Stage</label>
          <select value={form.stage} onChange={e=>setForm({...form,stage:e.target.value})}>
            {["Open","Quotation Sent","Won","Lost"].map(s=><option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="field"><label>Expected close date</label><input type="date" value={form.expectedClose} onChange={e=>setForm({...form,expectedClose:e.target.value})} /></div>
      </div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={()=>{ dispatch({type:"UPDATE_DEAL", id:d.id, payload:form}); onClose(); }}>Save changes</button>
      </div>
    </Modal>
  );
}

// Adds a blank item straight into this fee section — no search step. The row that appears is the
// normal editable item card (category/description/note/qty/price) already rendered by ItemSection/
// the quote's inline table editor, so the user just types straight into it.
function AddItemControl({ onAdd, label }) {
  return (
    <button type="button" className="btn btn-sm" onClick={()=>onAdd({ description:"", note:"", price:0 })}>
      <Plus size={13}/> {label}
    </button>
  );
}

// Same "Activity Fees" description match used when a Company Formation template is loaded (see
// activityIdxs below) — identifies the one line item that's genuinely billed per business
// activity, so the +Activity control only shows there, not on every quotation line item.
const isActivityFeeItem = (it) => (it?.description || "").trim().toLowerCase().startsWith("activity fees");

// Appends a numbered activity ("N - name") to a per-activity-billed line item's note and bumps
// its Quantity by 1 in the same step — e.g. "Activity Fees (QAR 300 per activity)" is charged per
// activity, so adding one more activity naturally means one more billable unit; Amount then just
// falls out of the item's existing qty × rate math, no separate calculation needed.
function AddActivityControl({ onAdd }) {
  const [value, setValue] = useState("");
  const add = () => {
    const name = value.trim();
    if (!name) return;
    onAdd(name);
    setValue("");
  };
  return (
    <div style={{ display:"flex", gap:6, marginTop:6, alignItems:"flex-start" }}>
      <div style={{ flex:1 }}>
        <ActivityTextInput value={value} onChange={setValue} placeholder="Add an activity…"
          onKeyDown={e=>{ if (e.key==="Enter") { e.preventDefault(); add(); } }} />
      </div>
      <button type="button" className="btn btn-sm" disabled={!value.trim()} onClick={add}><Plus size={13}/> Activity</button>
    </div>
  );
}

// A quotation document's line-item table and its totals summary, as two distinct bordered, rounded
// "cards" — the header is its own card, each fee-type group (Government Fee, then Professional Fee)
// is its own card below it, and the totals are their own card off to the right, same visual language
// as the rest of the app (.agw-card: 1px hairline border, 10-12px radius) instead of flat, edge-to-
// edge rows with no real boundary. Shared by QuoteDetailModal and QuotationTemplateEditor so the
// client-facing document and the template it starts from can never visually drift apart.
const DOC_CARD = { border:"1px solid var(--hair)", borderRadius:12, overflow:"hidden" };

function QuoteItemsCard({ blocks, hasGovItems, hasProfItems, editingNow, gridCols, themeColors, inputStyle, feeTypeContext, onFieldChange, onFieldsChange, onRemove, onAddActivity, onAddItem, govSuggestions=[], profSuggestions=[] }) {
  return (
    <div style={{ fontSize:12.5, marginBottom:16 }}>
      <div style={{ ...DOC_CARD, marginBottom:10 }}>
        <div style={{ display:"grid", gridTemplateColumns:gridCols, background:themeColors.headerBg }}>
          <div style={{ color:"#fff", padding:"10px 12px", fontWeight:600, fontSize:11.5, letterSpacing:".02em", textTransform:"uppercase" }}>#</div>
          <div style={{ color:"#fff", padding:"10px 12px", fontWeight:600, fontSize:11.5, letterSpacing:".02em", textTransform:"uppercase" }}>Item &amp; Description</div>
          {editingNow && <div style={{ color:"#fff", padding:"10px 12px", fontWeight:600, fontSize:11.5, letterSpacing:".02em", textTransform:"uppercase", textAlign:"right" }}>Qty</div>}
          <div style={{ color:"#fff", padding:"10px 12px", fontWeight:600, fontSize:11.5, letterSpacing:".02em", textTransform:"uppercase", textAlign:"right" }}>Rate</div>
          <div style={{ color:"#fff", padding:"10px 12px", fontWeight:600, fontSize:11.5, letterSpacing:".02em", textTransform:"uppercase", textAlign:"right" }}>Amount</div>
          {editingNow && <div />}
        </div>
      </div>

      {editingNow && !hasGovItems && (
        <div style={{ margin:"0 0 10px" }}><AddItemControl label="Add government fee item" onAdd={onAddItem("Government Fee")} /></div>
      )}

      {blocks.map((block, bi) => (
        <div key={bi} style={{ marginBottom:10 }}>
          <div style={DOC_CARD}>
            {block.items.map((r, ri) => {
              const rowBorder = ri === 0 ? "none" : "1px solid var(--hair)";
              return r.kind === "category" ? (
                <div key={r.key} style={{ background:r.bg, fontWeight:700, fontSize:11, letterSpacing:".03em", textTransform:"uppercase", color:"var(--ink-soft)", padding:"8px 12px", borderTop:rowBorder }}>
                  {r.label}
                </div>
              ) : (
                <div key={r.key} style={{ display:"grid", gridTemplateColumns:gridCols, alignItems:"start", background:r.bg, borderTop:rowBorder }}>
                  {/* Stays at the row's top (the grid's own alignItems:"start") instead of
                      centering across the whole cell — that used to put the number beside the
                      "Required" warning or the Note field once those appeared below a short/empty
                      description, reading as if the number belonged to them. While editing, the
                      Item Description line is a .doc-paper textarea with its own 9px top padding
                      (see the .doc-paper textarea rule above) on top of this cell's own 10px, so
                      the number's top padding is bumped to match — centered on that first line
                      itself, not just flush with the row's top edge. */}
                  <div style={{ padding: editingNow ? "19px 12px 10px" : "10px 12px" }}>{r.number}</div>
                  <div style={{ padding:"10px 12px" }}>
                    {editingNow ? (
                      <>
                        <ItemDescriptionInput style={inputStyle} value={r.it.description || ""} placeholder="Item description"
                          onChange={val=>onFieldChange(r.idx,"description",val)}
                          onPick={s=>onFieldsChange(r.idx,{ description:s.description, note:s.note, price:s.price })}
                          suggestions={isGovFeeLine(r.it, feeTypeContext) ? govSuggestions : profSuggestions} />
                        {!(r.it.description || "").trim() && <span style={{ fontSize:10, color:"var(--danger)", display:"block", marginTop:2 }}>Required</span>}
                        <AutoGrowTextarea style={{ ...inputStyle, fontSize:11, color:"var(--ink-soft)", marginTop:3 }} value={r.it.note || ""} onChange={e=>onFieldChange(r.idx,"note",e.target.value)} placeholder={"Note (optional) — a numbered list gets its own line per number, e.g. 1 - ... 2 - ..."} />
                        {isActivityFeeItem(r.it) && <AddActivityControl onAdd={(name)=>onAddActivity(r.idx,name)} />}
                      </>
                    ) : (<>
                      {r.it.description || r.it.service}
                      <NoteLines note={r.it.note} style={{ fontSize:11, color:"var(--ink-soft)", marginTop:2 }} bullet={!isGovFeeLine(r.it, feeTypeContext)} />
                    </>)}
                  </div>
                  {editingNow && (
                    <div style={{ padding:"10px 6px", textAlign:"right", alignSelf:"center" }}>
                      <input type="number" min={1} style={{ ...inputStyle, textAlign:"center", padding:"9px 6px" }} value={r.it.qty} onChange={e=>onFieldChange(r.idx,"qty",(e.target.value === "" ? "" : Number(e.target.value)))} />
                    </div>
                  )}
                  <div className="mono" style={{ padding:"10px 12px", textAlign:"right", fontVariantNumeric:"tabular-nums", alignSelf:"center" }}>
                    {editingNow ? (
                      <input type="number" style={{ ...inputStyle, textAlign:"center" }} value={r.it.price} onChange={e=>onFieldChange(r.idx,"price",(e.target.value === "" ? "" : Number(e.target.value)))} />
                    ) : Number(r.it.price).toFixed(2)}
                  </div>
                  <div className="mono" style={{ padding:"10px 12px", textAlign:"right", fontVariantNumeric:"tabular-nums", alignSelf:"center" }}>{(r.it.qty*r.it.price*(1-(r.it.discountPct||0)/100)).toFixed(2)}</div>
                  {editingNow && (
                    <div style={{ padding:"10px 8px", textAlign:"center", alignSelf:"center" }}>
                      <button type="button" className="btn btn-sm remove-item-btn" title="Remove" onClick={()=>onRemove(r.idx)}
                        style={{ color:"var(--danger)", background:"var(--danger-tint)", border:"none", borderRadius:10, width:28, height:28, padding:0, justifyContent:"center", flexShrink:0 }}>
                        <X size={13}/>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {editingNow && (
            <div style={{ margin:"8px 0 0" }}>
              <AddItemControl label={block.feeType === "Government Fee" ? "Add government fee item" : "Add professional fee item"} onAdd={onAddItem(block.feeType)} />
            </div>
          )}
        </div>
      ))}

      {editingNow && !hasProfItems && (
        <div style={{ margin:"0 0 10px" }}><AddItemControl label="Add professional fee item" onAdd={onAddItem("Professional Fee")} /></div>
      )}
    </div>
  );
}

function QuoteTotalsCard({ split, itemDiscountTotal, subtotal, discountAmount, total, editingNow, orderDiscount, orderDiscountType, onDiscountChange, onDiscountTypeChange, themeColors, inputStyle }) {
  const row = (label, value, opts = {}) => (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:16, padding:"6px 14px", ...opts.style }}>
      <span style={{ color:"var(--ink-soft)" }}>{label}</span>
      <span className="mono" style={{ fontVariantNumeric:"tabular-nums" }}>{value}</span>
    </div>
  );
  return (
    <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:24 }}>
      <div style={{ ...DOC_CARD, width:280, fontSize:13 }}>
        <div style={{ padding:"6px 0" }}>
          {split.govTotal > 0 && split.profTotal > 0 && (split.govFirst ? (
            <>{row("Government Fee Total", split.govTotal.toFixed(2))}{row("Professional Fee Total", split.profTotal.toFixed(2))}</>
          ) : (
            <>{row("Professional Fee Total", split.profTotal.toFixed(2))}{row("Government Fee Total", split.govTotal.toFixed(2))}</>
          ))}
          {itemDiscountTotal > 0 && row("Item Discount", `(-) ${itemDiscountTotal.toFixed(2)}`)}
          {row("Sub Total", subtotal.toFixed(2))}
          {(editingNow || discountAmount > 0) && (
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:16, padding:"6px 14px" }}>
              <span style={{ color:"var(--ink-soft)" }}>Discount{!editingNow && orderDiscountType==="percent" ? ` (${orderDiscount}%)` : ""}</span>
              {editingNow ? (
                <span style={{ display:"inline-flex", alignItems:"center", gap:4 }}>
                  (-) <input type="number" min={0} max={orderDiscountType==="percent" ? 100 : undefined}
                    style={{ ...inputStyle, width:60, textAlign:"center", display:"inline-block" }} value={orderDiscount||0}
                    onChange={e=>onDiscountChange(e.target.value === "" ? "" : Number(e.target.value))} />
                  <select value={orderDiscountType||"amount"} onChange={e=>onDiscountTypeChange(e.target.value)}
                    style={{ fontSize:11, border:"1px solid var(--hair)", borderRadius:6, padding:"1px 3px", background:"var(--gold-tint)" }}>
                    <option value="amount">QAR</option>
                    <option value="percent">%</option>
                  </select>
                </span>
              ) : <span className="mono" style={{ fontVariantNumeric:"tabular-nums" }}>(-) {discountAmount.toFixed(2)}</span>}
            </div>
          )}
        </div>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"11px 14px", background:themeColors.totalBg, borderTop:"1px solid var(--hair)" }}>
          <span style={{ fontWeight:700, fontSize:14, color:themeColors.totalText }}>Total</span>
          <span className="mono" style={{ fontWeight:700, fontSize:14, color:themeColors.totalText, fontVariantNumeric:"tabular-nums" }}>QAR {total.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}

function QuoteBuilderModal({ dealId=null, customerName="", defaultService=SERVICES[0], editableCustomer=false, customerOptions=[], services=SERVICES, itemCatalog=[], dispatch, templates, subscriptionPlans={}, subscriptions=[], role=null, employees=[], defaultOwner="", onClose, onCreated }) {
  const [showNewService, setShowNewService] = useState(false);
  const [customer, setCustomer] = useState(customerName);
  // Admin-only: lets whoever is building the quotation attribute it to a different salesperson
  // than themselves (e.g. entering a quotation on a rep's behalf). Left blank, the backend falls
  // back to the linked deal's owner or the creator, exactly as before this existed.
  const isAdmin = ADMIN_LIKE.includes(role);
  // Admin-tier users are selectable too — an admin can be the one who actually sold/handled a
  // quotation, not only sales_exec/sales_manager.
  const salesPeople = employees.filter(e => e.roles.some(r => r === "sales_exec" || r === "sales_manager" || ADMIN_LIKE.includes(r)));
  const [owner, setOwner] = useState(defaultOwner || "");
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [templateService, setTemplateService] = useState(defaultService);
  const [theme, setTheme] = useState("teal");
  const [subject, setSubject] = useState("");
  // Starts at 0 — the deal has no value of its own to seed from (it's the other way around now:
  // the deal's value is derived from this quotation once it's saved, via syncDealValue on the
  // backend). Real pricing comes from loading the service's fee template below, or typing it in.
  const [items, setItems] = useState([{ category: "", service: defaultService, description: "", note: "", qty: 1, price: 0, discountPct: 0 }]);
  const [orderDiscount, setOrderDiscount] = useState(0);
  const [orderDiscountType, setOrderDiscountType] = useState("amount");
  const [bank, setBank] = useState("");
  const [footerNote, setFooterNote] = useState("");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  // Government Fee lines are trusted straight from the template — nothing to review per line, so
  // there's no per-item editor for them here. Professional Fee is reviewed as one confirmable
  // amount (the number salespeople actually negotiate per deal), but as long as that number is
  // left exactly as the template loaded it, every Professional Fee item from the template still
  // goes into the quotation individually — same as Government Fee — instead of being silently
  // collapsed into a single generic line. Only an actual override (the amount changed from what
  // the template summed to) falls back to one combined line, since per-item proportions for an
  // arbitrary negotiated total would be guesswork. Full per-line editing is still available after
  // creation via the existing Edit action on the quotation itself.
  const [profFee, setProfFee] = useState(0);
  const govLines = items.filter(it => isGovFeeLine(it, undefined));
  const profLines = items.filter(it => !isGovFeeLine(it, undefined));
  const firstProfTemplateLine = items.find(it => !isGovFeeLine(it, undefined));
  const govTotal = govLines.reduce((a, it) => a + it.qty * it.price * (1 - (it.discountPct || 0) / 100), 0);
  const profTemplateTotal = profLines.reduce((a, it) => a + it.qty * it.price * (1 - (it.discountPct || 0) / 100), 0);
  const profFeeUnchanged = Math.abs(profFee - profTemplateTotal) < 0.005;
  const finalItems = [...govLines, ...(profFeeUnchanged ? profLines : (profFee > 0 ? [{
    category: firstProfTemplateLine?.category || "",
    service: templateService,
    description: firstProfTemplateLine?.description || "PROFESSIONAL FEE IS INCLUSIVE OF THE FOLLOWING:",
    note: firstProfTemplateLine?.note || "",
    qty: 1, price: profFee, discountPct: 0, feeType: "Professional Fee",
  }] : []))];
  const { subtotal, itemDiscountTotal, discountAmount, total } = quoteTotals(finalItems, orderDiscount, orderDiscountType);
  const hasDiscount = finalItems.some(it => it.discountPct > 0) || orderDiscount > 0;
  // One merged template per service (Professional Fee and Government Fee lines share the same
  // template, tagged per item — see quotation_templates in schema.sql), so there's no fee-type
  // keying to do here anymore.
  const tpl = templates[templateService];

  // "Activity Fees" is the one template line that's genuinely different per quotation — it's
  // priced per business activity, not a flat fee — so loading a template that has it pauses to
  // ask which activities apply, then expands it into one numbered line per activity (matching
  // how these are actually written up: "1 - Retail Sale of...", "2 - ..."). A merged template can
  // have up to two such lines (one Professional Fee, one Government Fee) — the same activity list
  // fills in both, since they describe the same business activities.
  const [activityPrompt, setActivityPrompt] = useState(null); // { tpl, activityIdxs, activities: string[] }

  // Any service that's also sold as a structured subscription (currently just Growth Partner
  // Program) gets a package/tier picker here instead of everyone hand-typing "Silver - 1 Year
  // Package" into Subject and eyeballing the price — see subscription_tiers/mapTier. Sourcing the
  // tier list from the Subscriptions module (not a separate hardcoded list) keeps a quotation's
  // package pricing from ever drifting out of sync with what Subscriptions actually sells.
  const packageTiers = subscriptionPlans[templateService]?.tiers || [];
  // Flags a customer who already has a live subscription for this exact structured-subscription
  // service (matched by name, same as isGrowthPartnerCustomer elsewhere) — building a second
  // quotation for it is almost always a mistake (the previous one's already active), caught here
  // before it turns into a duplicate sales order/job card/subscription later in the pipeline.
  const existingSub = customer && packageTiers.length > 0
    ? subscriptions.find(s => s.customer === customer && s.plan === templateService && !["Cancelled","Expired"].includes(subStatusOf(s)))
    : null;
  const [selectedPackage, setSelectedPackage] = useState("");
  useEffect(() => { setSelectedPackage(""); }, [templateService]);
  const applyPackage = (tierName) => {
    setSelectedPackage(tierName);
    const tier = packageTiers.find(t => t.name === tierName);
    if (!tier) return;
    setSubject(`${templateService.replace(/ Program$/, "")} - ${tier.name} - 1 Year Package`);
    const idx = items.findIndex(it => (it.description || "").trim().toLowerCase().startsWith("package"));
    const targetIdx = idx === -1 ? 0 : idx;
    const next = items.map((it, i) => i === targetIdx ? { ...it, price: tier.annualFee, note: tierEntitlementsNote(tier) } : it);
    setItems(next);
    setProfFee(next.filter(it => !isGovFeeLine(it, undefined)).reduce((a, it) => a + it.qty * it.price * (1 - (it.discountPct || 0) / 100), 0));
  };

  const applyTemplate = (loadedTpl, loadedItems) => {
    const mapped = loadedItems.map(it => ({ ...it }));
    setItems(mapped);
    setProfFee(mapped.filter(it => !isGovFeeLine(it, undefined)).reduce((a, it) => a + it.qty * it.price * (1 - (it.discountPct || 0) / 100), 0));
    setTerms(loadedTpl.terms || "");
    setNotes(loadedTpl.notes || "");
    setSubject(loadedTpl.subject || "");
    setOrderDiscount(loadedTpl.orderDiscount || 0);
    setOrderDiscountType(loadedTpl.orderDiscountType || "amount");
    setBank(loadedTpl.bank || "");
    setFooterNote(loadedTpl.footerNote || "");
  };

  const loadTemplate = () => {
    if (!tpl) return;
    // Always load the template's items immediately and unconditionally — never gated behind the
    // activity prompt below. It used to return early instead of calling applyTemplate whenever an
    // Activity Fees line needed naming, so cancelling or dismissing that prompt (the X, Escape, a
    // click outside it) left the whole builder stuck on its blank starting placeholder: no
    // Government Fee items, no Professional Fee items, nothing from the template at all. Now a
    // skipped prompt just leaves the template's own generic "Activity Fees" line in place instead
    // of one expanded per named activity — every other item is unaffected either way.
    applyTemplate(tpl, tpl.items);
    // startsWith, not exact match — a template's Activity Fees line can carry extra explanatory
    // text after the label (e.g. "Activity Fees (QAR 300 to 500 for one activity...)"), which an
    // exact-equality check would miss entirely, silently skipping the activity-list prompt.
    const activityIdxs = tpl.items.reduce((acc, it, idx) => {
      if ((it.description || "").trim().toLowerCase().startsWith("activity fees")) acc.push(idx);
      return acc;
    }, []);
    if (activityIdxs.length) {
      setActivityPrompt({ tpl, activityIdxs, activities: [""] });
    }
  };

  // Picking the service already tells us which template applies, so load it the moment it's
  // selected (or on open, for whatever service the modal started on) instead of requiring a
  // separate "Load template" click.
  useEffect(() => {
    if (!tpl) return;
    loadTemplate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateService]);

  const confirmActivities = () => {
    const { tpl: pendingTpl, activityIdxs, activities } = activityPrompt;
    const named = activities.map(a => a.trim()).filter(Boolean);
    // One row per Activity Fees line, not one per activity — qty carries the activity count so
    // Amount (qty × rate) still comes out correct, and every activity is listed in the note,
    // numbered in order.
    const newItems = pendingTpl.items.map((it, idx) => {
      if (!activityIdxs.includes(idx) || !named.length) return it;
      return { ...it, qty: named.length, note: named.map((text, i) => `${i + 1} - ${text}`).join("\n") };
    });
    applyTemplate(pendingTpl, newItems);
    setActivityPrompt(null);
  };

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const handleSubmit = async () => {
    setSaving(true);
    setSaveError("");
    try {
      const payload = { dealId, customer, items: finalItems, terms, notes, subject, theme, orderDiscount, orderDiscountType, packageTier: selectedPackage || null, bank, footerNote, owner: owner || undefined };
      const r = await dispatch({ type:"CREATE_QUOTATION", payload });
      onCreated?.(r?.id);
      onClose();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Build quotation" sub={editableCustomer ? "All amounts in QAR" : `${customer} — all amounts in QAR`} onClose={onClose} width={620}>
      {editableCustomer && (
        <div className="row2">
          <div className="field">
            <label>Customer</label>
            <div style={{ display:"flex", gap:6 }}>
              <input list="customer-options" value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="Type or pick a customer" style={{ flex:1 }} />
              <button type="button" className="btn btn-sm" onClick={()=>setShowNewCustomer(true)} title="Create new customer"><Plus size={13}/></button>
            </div>
            <datalist id="customer-options">{customerOptions.map(n => <option key={n} value={n} />)}</datalist>
          </div>
          <div className="field">
            <label>Primary service (for template)</label>
            <div style={{ display:"flex", gap:6 }}>
              <select value={templateService} onChange={e=>setTemplateService(e.target.value)} style={{ flex:1 }}>
                {services.map(s=><option key={s}>{s}</option>)}
              </select>
              <button type="button" className="btn btn-sm" onClick={()=>setShowNewService(true)} title="Add a new service"><Plus size={13}/></button>
            </div>
          </div>
        </div>
      )}
      {showNewCustomer && <NewCustomerModal dispatch={dispatch} onClose={()=>setShowNewCustomer(false)} onCreated={(name)=>setCustomer(name)} />}
      {showNewService && <AddServiceOptionModal dispatch={dispatch} onClose={()=>setShowNewService(false)} onCreated={(name)=>setTemplateService(name)} />}
      {tpl && (
        <div style={{ fontSize:12, color:"var(--ink-soft)", marginBottom:14 }}>
          <Files size={13} style={{verticalAlign:-2,marginRight:5}}/>Loaded the saved {templateService} template — edit any line below if this job needs something different.
        </div>
      )}
      {existingSub && (
        <div className="side-note" style={{ marginTop:0, borderColor:"#F2C089", background:"var(--gold-tint)" }}>
          <AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>
          {customer} already has an active {templateService} subscription ({existingSub.tier}, expires {fmtDate(existingSub.expiryDate)}) — check this isn't a duplicate before continuing.
        </div>
      )}
      {packageTiers.length > 0 && (
        <div className="field">
          <label>Package</label>
          <select value={selectedPackage} onChange={e=>applyPackage(e.target.value)}>
            <option value="">Select a package…</option>
            {packageTiers.map(t=><option key={t.name} value={t.name}>{t.name} — {money(t.annualFee)}</option>)}
          </select>
        </div>
      )}
      <div className="field">
        <label>Template theme</label>
        <ThemePicker value={theme} onChange={setTheme} />
      </div>
      {activityPrompt && (
        <Modal title="Business activities" sub="One Activity Fees line will be added per activity, numbered in order." onClose={()=>setActivityPrompt(null)} width={480}>
          {activityPrompt.activities.map((a, i) => (
            <div key={i} className="field" style={{ display:"flex", gap:6, alignItems:"flex-end" }}>
              <div style={{ flex:1 }}>
                <label>{`Activity ${i + 1}`}</label>
                <ActivityTextInput value={a} autoFocus={i===0}
                  onChange={val=>setActivityPrompt(p=>({ ...p, activities: p.activities.map((x,idx)=>idx===i?val:x) }))}
                  placeholder="e.g. Retail Sale of Fire Protection and Safety Equipment, Tools, and Materials" />
              </div>
              {activityPrompt.activities.length > 1 && (
                <button type="button" className="btn btn-sm btn-ghost" style={{ color:"var(--danger)" }}
                  onClick={()=>setActivityPrompt(p=>({ ...p, activities: p.activities.filter((_,idx)=>idx!==i) }))}><Trash2 size={13}/></button>
              )}
            </div>
          ))}
          <button type="button" className="btn btn-sm" style={{ marginBottom: 16 }}
            onClick={()=>setActivityPrompt(p=>({ ...p, activities: [...p.activities, ""] }))}><Plus size={13}/> Add another activity</button>
          <div className="side-note" style={{ marginTop:0 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>At least one business activity is required for Company Formation quotations.</div>
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
            <button className="btn" onClick={()=>setActivityPrompt(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={!activityPrompt.activities.some(a=>a.trim())} onClick={confirmActivities}>Continue</button>
          </div>
        </Modal>
      )}
      {isAdmin && salesPeople.length > 0 && (
        <div className="field">
          <label>Sales person</label>
          <select value={owner} onChange={e=>setOwner(e.target.value)}>
            <option value="">{dealId ? "Deal owner (default)" : "Myself (default)"}</option>
            {salesPeople.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </div>
      )}
      <div className="field"><label>Subject</label><input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="e.g. 100% FOREIGN OWNERSHIP COMPANY FORMATION - Government Fees" /></div>

      <div className="agw-card" style={{ background:"var(--page)", marginBottom:14 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: govLines.length ? 8 : 0 }}>
          <strong style={{ fontSize:13 }}>Government Fee</strong>
          <span className="mono" style={{ fontSize:13 }}>{money(govTotal)}</span>
        </div>
        {govLines.length === 0 ? (
          <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>No Government Fee items in this template.</div>
        ) : (
          <div style={{ display:"grid", gridTemplateColumns:"1fr auto", rowGap:6, columnGap:16 }}>
            {govLines.map((it,i) => (
              <React.Fragment key={i}>
                <span style={{ fontSize:12.5, color:"var(--ink-soft)" }}>{it.description || it.service}{it.qty > 1 ? ` × ${it.qty}` : ""}</span>
                <span className="mono" style={{ fontSize:12.5, color:"var(--ink-soft)", whiteSpace:"nowrap", textAlign:"right" }}>{money(it.qty * it.price * (1 - (it.discountPct || 0) / 100))}</span>
              </React.Fragment>
            ))}
          </div>
        )}
        <div style={{ fontSize:11, color:"var(--ink-soft)", marginTop:8 }}>Loaded from the {templateService} template — pass-through to the client, nothing to review here.</div>
      </div>

      <div className="agw-card" style={{ background:"var(--page)", marginBottom:14 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: profLines.length ? 8 : 0 }}>
          <strong style={{ fontSize:13 }}>Professional Fee — included in this template</strong>
          <span className="mono" style={{ fontSize:13 }}>{money(profLines.reduce((a,it) => a + it.qty * it.price * (1 - (it.discountPct || 0) / 100), 0))}</span>
        </div>
        {profLines.length === 0 ? (
          <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>No Professional Fee items in this template.</div>
        ) : (
          <div style={{ display:"grid", gridTemplateColumns:"1fr auto", rowGap:6, columnGap:16 }}>
            {profLines.map((it,i) => (
              <React.Fragment key={i}>
                <span style={{ fontSize:12.5, color:"var(--ink-soft)" }}>{it.description || it.service}{it.qty > 1 ? ` × ${it.qty}` : ""}</span>
                <span className="mono" style={{ fontSize:12.5, color:"var(--ink-soft)", whiteSpace:"nowrap", textAlign:"right" }}>{money(it.qty * it.price * (1 - (it.discountPct || 0) / 100))}</span>
              </React.Fragment>
            ))}
          </div>
        )}
        <div style={{ fontSize:11, color:"var(--ink-soft)", marginTop:8 }}>
          {profFeeUnchanged
            ? "These items will each appear on the quotation individually, same as Government Fee. Change the amount below only if this job's actual fee is different — that combines them into one line instead."
            : "The amount below no longer matches these items' total, so the quotation will show one combined Professional Fee line instead of itemizing them — reset it to the total shown above to itemize again."}
        </div>
      </div>

      <div className="field">
        <label>Professional Fee (QAR) <span style={{color:"var(--danger)"}}>*</span></label>
        <input type="number" min="0" value={profFee} onChange={e=>setProfFee(Math.max(0, Number(e.target.value) || 0))}
          style={profFee <= 0 ? { borderColor:"var(--danger)" } : undefined} />
        {profFee <= 0 && <div style={{ fontSize:11.5, color:"var(--danger)", marginTop:4 }}>Required — enter the Professional Fee to complete this quotation.</div>}
      </div>

      <div style={{ marginTop: 6, borderTop:"1px solid var(--hair)", paddingTop: 12 }}>
        {itemDiscountTotal > 0 && (
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, color:"var(--ink-soft)" }}>
            <span>Item Discount</span><span className="mono">(-) {money(itemDiscountTotal)}</span>
          </div>
        )}
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, color:"var(--ink-soft)", marginTop: itemDiscountTotal > 0 ? 4 : 0 }}>
          <span>Sub Total</span><span className="mono">{money(subtotal)}</span>
        </div>
        {discountAmount > 0 && (
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, color:"var(--ink-soft)", marginTop:4 }}>
            <span>Discount{orderDiscountType === "percent" ? ` (${orderDiscount}%)` : ""}</span><span className="mono">(-) {money(discountAmount)}</span>
          </div>
        )}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop: 8 }}>
          <div>
            <div style={{ fontSize: 12, color:"var(--ink-soft)" }}>Quotation total</div>
            <div className="disp" style={{ fontSize: 20 }}>{money(total)}</div>
          </div>
          {hasDiscount && <div className="side-note" style={{marginTop:0}}><AlertTriangle size={13} style={{verticalAlign:-2, marginRight:4}}/>Discount applied — this will route to the Sales Manager for approval before sending.</div>}
        </div>
      </div>

      {saveError && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving || !customer || profFee <= 0} onClick={handleSubmit}>
          {saving ? "Saving…" : "Complete quotation"}
        </button>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* QUOTATIONS                                                              */
/* ---------------------------------------------------------------------- */

function QuotationsPage({ state, dispatch, role, userId, highlightId, autoOpenPdf=false, onHighlightHandled, setPage, onViewQuotation, onViewCustomer, onSalesOrderCreated, glassTheme }) {
  const [openId, setOpenId] = useState(null);
  // Set alongside openId when opened via the Edit action, so the modal jumps straight into Visual
  // edit — Draft/Pending Manager Approval quotations are editable regardless of role, but that was
  // only reachable by opening the row then clicking Visual edit, which wasn't an obvious path for
  // most users.
  const [openInEdit, setOpenInEdit] = useState(false);
  // Derived, not a frozen snapshot — so in-modal actions (favorite toggle, etc.) that refresh
  // state.quotations are reflected immediately instead of only after closing and reopening.
  const open = openId ? state.quotations.find(q => q.id === openId) : null;
  const [cloneFor, setCloneFor] = useState(null);
  const [removeQuote, setRemoveQuote] = useState(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [query, setQuery] = useState("");
  const { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range } = usePeriod("all");
  const [ownerFilter, setOwnerFilter] = useState("");
  const owned = role === "sales_exec" ? state.quotations.filter(q => q.owner === userId || !q.owner) : state.quotations;
  const periodFiltered = owned.filter(q => inRange(q.createdAt, range));
  const salespeople = [...new Map(periodFiltered.map(q => q.owner).filter(Boolean).map(id => [id, state.employees.find(e => e.id === id)]).filter(([,e]) => e)).values()];
  const ownerFiltered = ownerFilter ? periodFiltered.filter(q => q.owner === ownerFilter) : periodFiltered;
  const rows = (favoritesOnly ? ownerFiltered.filter(q => q.favorite) : ownerFiltered)
    .filter(q => [q.customer, q.id].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase()))
    .slice().sort((a,b) => (b.favorite?1:0) - (a.favorite?1:0));
  const favoriteCount = ownerFiltered.filter(q => q.favorite).length;
  const pg = usePagination(rows);
  const total = q => quoteTotals(q.items, q.orderDiscount, q.orderDiscountType || "amount").total;
  const profFees = q => professionalFeeAmount(q.items, q.orderDiscount, q.feeType, q.orderDiscountType);
  const customerOptions = state.customers.map(c=>c.name);
  const isAdmin = ADMIN_LIKE.includes(role);

  // "View quotation" (from Deals) either scrolls the row into view (existing quotation), or — right
  // after Build quotation creates a new one — opens it straight up, so the salesperson sees the
  // actual document immediately instead of a highlighted row they still have to click into.
  useEffect(() => {
    if (!highlightId) return;
    if (autoOpenPdf) {
      setOpenId(highlightId);
      onHighlightHandled?.();
      return;
    }
    const el = document.getElementById(`quote-row-${highlightId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightId, autoOpenPdf]);

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:10 }}>
        <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, cursor:"pointer" }}>
          <input type="checkbox" checked={favoritesOnly} onChange={e=>setFavoritesOnly(e.target.checked)} />
          <Star size={14} style={{ color:"var(--gold)" }} fill={favoritesOnly ? "var(--gold)" : "none"} />
          Favorites only {favoriteCount > 0 && `(${favoriteCount})`}
        </label>
        <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
          <PeriodFilter period={period} setPeriod={setPeriod} customFrom={customFrom} setCustomFrom={setCustomFrom} customTo={customTo} setCustomTo={setCustomTo} />
          {role !== "sales_exec" && (
            <select value={ownerFilter} onChange={e=>setOwnerFilter(e.target.value)}
              style={{ fontSize:13, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", background:"var(--surface)" }}>
              <option value="">All salespeople</option>
              <option value={userId}>My quotations</option>
              {salespeople.filter(e=>e.id!==userId).map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          )}
          <div style={{ position:"relative", maxWidth: 260 }}>
            <Search size={15} style={{ position:"absolute", left:12, top:9, color:"var(--ink-soft)" }} />
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search quotations"
              style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"7px 12px 7px 34px", fontSize:13, background:"var(--surface)" }} />
          </div>
          <button className="btn btn-sm" onClick={()=>exportCSV("quotations.csv",
            ["Quotation ID","Created","Customer","Service","Sales Person","Lead Type","Fee Type","Amount (QAR)","Professional Fees (QAR)","Valid Till","Status"],
            rows.map(q=>[q.id, q.createdAt, q.customer, q.items[0]?.service||"", state.employees.find(t=>t.id===q.owner)?.name||"", quotationOrigin(state, q), quotationFeeTypeLabel(q), total(q), profFees(q), q.validTill, q.status]))}>
            <Download size={13}/> Export
          </button>
        </div>
      </div>
      <div className="agw-card" style={{ padding: 0 }}>
        {rows.length === 0 ? <Empty icon={favoritesOnly ? Star : FileText} text={favoritesOnly ? "No favorite quotations yet — star a quotation to use it as a go-to format." : "No quotations yet — create one from an open Deal's \"Create quotation\" button."} /> : (
        <table className="agw-table">
          <thead><tr><th>#</th><th></th><th>Quotation</th><th>Created</th><th>Customer</th><th>Service</th><th>Sales person</th><th>Lead type</th><th>Amount (QAR)</th><th>Professional fees (QAR)</th><th>Valid till</th><th>Status</th><th></th><th></th></tr></thead>
          <tbody>
            {pg.pageRows.map((q, i) => {
              // An unread "quotation_approved" notification addressed to this user and naming
              // this exact quotation (body is written to start with the id — see
              // /:id/approve-discount) — that's "this just got approved for you", not a stale
              // Sent quotation from last month. Clicking anywhere on the row acknowledges it.
              const approvalNotif = state.notifications.find(n => n.type === "quotation_approved" && !n.read && (n.body || "").startsWith(`${q.id} `));
              const openThis = () => {
                setOpenId(q.id);
                if (highlightId) onHighlightHandled();
                if (approvalNotif) dispatch({type:"MARK_NOTIF_READ", id:approvalNotif.id});
              };
              return (
              <tr key={q.id} id={`quote-row-${q.id}`}
                onClick={openThis}
                className={approvalNotif ? "quote-row-approved" : undefined}
                style={q.id === highlightId ? { background:"var(--gold-tint)", boxShadow:"inset 3px 0 0 var(--gold)" } : undefined}>
                <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{pg.start + i + 1}</td>
                <td>
                  <button className="btn btn-sm btn-ghost" title={q.favorite ? "Remove from favorites" : "Mark as favorite"}
                    onClick={(e)=>{ e.stopPropagation(); dispatch({type:"TOGGLE_QUOTATION_FAVORITE", id:q.id}); }}>
                    <Star size={14} style={{ color: q.favorite ? "var(--gold)" : "var(--ink-soft)" }} fill={q.favorite ? "var(--gold)" : "none"} />
                  </button>
                </td>
                <td><button type="button" className="quote-id-link mono" onClick={(e)=>{ e.stopPropagation(); openThis(); }}>{q.id}</button></td>
                <td className="mono" style={{fontSize:12}}>{fmtDate(q.createdAt)}</td>
                <td><CustomerNameLink name={q.customer} state={state} onOpen={(cust)=>onViewCustomer(cust.id)} /></td>
                <td style={{maxWidth:180}}>{q.items[0]?.service || "—"}</td>
                <td>{state.employees.find(t=>t.id===q.owner)?.name || "—"}</td>
                <td><Stamp tone={originTone(quotationOrigin(state, q))}>{quotationOrigin(state, q)}</Stamp></td>
                <td className="mono">{money(total(q))}</td>
                <td className="mono">{money(profFees(q))}</td>
                <td className="mono" style={{fontSize:12}}>{fmtDate(q.validTill)}</td>
                <td><Stamp tone={statusTone(q.status)}>{quotationStatusLabel(q.status, role)}</Stamp></td>
                <td style={{display:"flex",gap:2}}>
                  <button className="btn btn-sm btn-ghost" title="View" onClick={(e)=>{ e.stopPropagation(); openThis(); }}><Eye size={13}/> View</button>
                  <button className="btn btn-sm btn-ghost" title="Clone" onClick={(e)=>{ e.stopPropagation(); setCloneFor(q); }}><Copy size={13}/></button>
                </td>
                <td onClick={e=>e.stopPropagation()}>
                  <RowActions
                    onEdit={["Draft","Pending Manager Approval"].includes(q.status) ? ()=>{ setOpenId(q.id); setOpenInEdit(true); if (highlightId) onHighlightHandled(); } : null}
                    onRemove={isAdmin ? ()=>setRemoveQuote(q) : null} />
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>)}
        <PaginationBar {...pg} />
      </div>
      {open && <QuoteDetailModal quotation={open} state={state} dispatch={dispatch} role={role} userId={userId} customerOptions={customerOptions} templates={state.quotationTemplates} startInEdit={openInEdit} onClose={()=>{ setOpenId(null); setOpenInEdit(false); }}
        setPage={setPage} onViewQuotation={onViewQuotation} onViewCustomer={onViewCustomer} onSalesOrderCreated={onSalesOrderCreated} />}
      {cloneFor && <CloneQuoteModal quotation={cloneFor} customerOptions={customerOptions} dispatch={dispatch} onClose={()=>setCloneFor(null)} />}
      {removeQuote && <ConfirmModal title={`Remove ${removeQuote.id}?`} body={`${removeQuote.customer} — ${removeQuote.status}. This can't be undone. Blocked if it already has a Sales Order.`}
        onConfirm={async ()=>{ try { await dispatch({type:"DELETE_QUOTATION", id:removeQuote.id}); } catch (err) { alert(err instanceof ApiError ? err.message : "Couldn't delete — please try again."); } }}
        onClose={()=>setRemoveQuote(null)} />}
    </div>
  );
}

function CloneQuoteModal({ quotation: q, customerOptions, dispatch, onClose, onCloned }) {
  const [customer, setCustomer] = useState(q.customer);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const changed = customer.trim() && customer.trim() !== q.customer;
  return (
    <Modal title={`Clone ${q.id}`} sub="Confirm or change the customer before creating the new draft." onClose={onClose}>
      <div className="field">
        <label>Customer</label>
        <div style={{ display:"flex", gap:6 }}>
          <input list="clone-customer-options" value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="Customer name" autoFocus style={{ flex:1 }} />
          <button type="button" className="btn btn-sm" onClick={()=>setShowNewCustomer(true)} title="Create new customer"><Plus size={13}/></button>
        </div>
        <datalist id="clone-customer-options">{customerOptions.map(n => <option key={n} value={n} />)}</datalist>
      </div>
      {changed && <div className="side-note" style={{marginTop:0}}><AlertTriangle size={13} style={{verticalAlign:-2, marginRight:4}}/>This clone will be created as a standalone draft, not linked to the original deal.</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!customer.trim()} onClick={()=>{
          dispatch({type:"CLONE_QUOTATION", id:q.id, customer:customer.trim()});
          onClose();
          if (onCloned) onCloned();
        }}>Clone quotation</button>
      </div>
      {showNewCustomer && <NewCustomerModal dispatch={dispatch} onClose={()=>setShowNewCustomer(false)} onCreated={(name)=>setCustomer(name)} />}
    </Modal>
  );
}

function QuoteDetailModal({ quotation: q, state, dispatch, role, userId, customerOptions=[], templates={}, onClose, startInEdit=false, setPage, onViewQuotation, onViewCustomer, onSalesOrderCreated }) {
  const [cloning, setCloning] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const [revising, setRevising] = useState(false);
  const confirm = useConfirm();
  const editable = ["Draft","Pending Manager Approval"].includes(q.status);
  const isAdmin = ADMIN_LIKE.includes(role);
  // Once sent to the client, the only way back to an editable Draft is a deliberate revision —
  // available any time before a Sales Order actually exists for this quotation (Approved is
  // included too since Government Fee quotations go straight to Approved with no sales order at
  // all, and revising a non-Government one after Approved is an admin's explicit call to undo an
  // already-created sales order, not something to allow by accident).
  const revisable = ["Sent","Under Negotiation","Client Accepted","Approved"].includes(q.status);
  const customerEmail = state?.customers.find(c=>c.name===q.customer)?.email;
  const linkedSalesOrder = state?.salesOrders.find(so => so.quotationId === q.id);
  const govSuggestions = useMemo(() => buildItemSuggestions(state?.quotations || [], true), [state?.quotations]);
  const profSuggestions = useMemo(() => buildItemSuggestions(state?.quotations || [], false), [state?.quotations]);

  // "content" holds the committed (saved) text/items shown everywhere in this modal.
  // "draft" is the working copy while Visual edit is active.
  const [content, setContent] = useState(() => ({
    subject: q.subject || "", items: q.items.map(it => ({...it})), notes: q.notes || "",
    terms: q.terms || "", orderDiscount: q.orderDiscount || 0, orderDiscountType: q.orderDiscountType || "amount",
    bank: q.bank || "", footerNote: q.footerNote || "",
    theme: q.theme || "charcoal", createdAt: q.createdAt || "",
  }));
  const [visualEdit, setVisualEdit] = useState(startInEdit);
  const [draft, setDraft] = useState(() => startInEdit ? { ...content, items: content.items.map(it=>({...it})) } : null);
  const [downloading, setDownloading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  // Every status-transition button (Send to client, Approve discount, Create sales order, ...)
  // used to fire dispatch() without awaiting it and close the modal immediately regardless of
  // outcome — so a failed call (e.g. "create sales order" erroring) looked identical to a
  // successful one, with nothing left to show for it. Route them all through this instead.
  const runAction = async (action, { keepOpen = false, onSuccess } = {}) => {
    setActionBusy(true);
    setActionError("");
    try {
      const result = await dispatch(action);
      onSuccess?.(result);
      if (!keepOpen) onClose();
      return result;
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Couldn't complete this action — please try again.");
    } finally {
      setActionBusy(false);
    }
  };
  // After Approve & send, stay on this quotation (instead of closing back to the list) and draw
  // the eye to Download — that's the very next thing the approver needs to do with it.
  const [justApproved, setJustApproved] = useState(false);

  // `content` is the committed (saved) copy; `draft` is the staged working copy while Visual edit
  // is active — `src` is whichever of the two is currently on screen.
  const src = visualEdit && draft ? draft : content;
  const editingNow = visualEdit && !!draft;
  const cq = { ...q, ...src };
  const { total } = quoteTotals(cq.items, cq.orderDiscount, cq.orderDiscountType || "amount");
  const hasDiscount = cq.items.some(it=>it.discountPct>0) || (cq.orderDiscount||0) > 0;
  const myDesignation = state?.employees.find(e=>e.id===userId)?.designation;
  const assignedApproverDesignations = (state?.approvalTypes||[]).find(t=>t.key==="quotation_approval")?.approverDesignations || [];
  // Module Access > Quotations > Edit, granted to this specific user, lets them approve and
  // revise their OWN quotations without a Sales Manager/Admin — it never extends to anyone else's.
  const canSelfServiceOwnQuotation = q.owner === userId && !!state?.myModulePermissions?.quotations?.canEdit;
  const canApprove = role === "sales_manager" || ADMIN_LIKE.includes(role) || (myDesignation && assignedApproverDesignations.includes(myDesignation)) || canSelfServiceOwnQuotation;
  // Sales person is attribution metadata, not something the client's document shows — kept here,
  // in the admin-facing detail view (and the list table), and reassignable regardless of status
  // since it's a correction, not a content edit.
  // Admin-tier users are selectable too — an admin can be the one who actually sold/handled a
  // quotation, not only sales_exec/sales_manager.
  const salesPeople = (state?.employees || []).filter(e => e.roles.some(r => r === "sales_exec" || r === "sales_manager" || ADMIN_LIKE.includes(r)));
  const salesPeopleOptions = q.owner && !salesPeople.some(e=>e.id===q.owner)
    ? [...salesPeople, state?.employees.find(e=>e.id===q.owner)].filter(Boolean)
    : salesPeople;

  const [savingVisual, setSavingVisual] = useState(false);
  const [visualSaveError, setVisualSaveError] = useState("");
  const startVisualEdit = () => { setDraft({ ...content, items: content.items.map(it=>({...it})) }); setVisualEdit(true); setVisualSaveError(""); };
  const saveVisualEdit = async () => {
    setSavingVisual(true);
    setVisualSaveError("");
    try {
      await dispatch({ type:"UPDATE_QUOTATION", id:q.id, payload:{ ...draft, customer:q.customer, feeType:q.feeType } });
      setContent(draft);
      setDraft(null);
      setVisualEdit(false);
    } catch (err) {
      setVisualSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSavingVisual(false);
    }
  };
  const cancelVisualEdit = () => { setDraft(null); setVisualEdit(false); setVisualSaveError(""); };
  const updDraft = (field, val) => setDraft(d => ({ ...d, [field]: val }));

  return (
    <Modal title={q.id} sub={<CustomerNameLink name={q.customer} state={state} onOpen={(cust)=>{ onClose(); onViewCustomer(cust.id); }} />} onClose={onClose} width={960}>
      {/* Identity row: who's selling this, plus the two always-available icon actions. */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:8 }}>
        <div style={{ display:"flex", alignItems:"center", gap:6, fontSize:12.5, color:"var(--ink-soft)" }}>
          <span>Sales person:</span>
          {isAdmin ? (
            <select value={q.owner || ""} onChange={e=>dispatch({type:"SET_QUOTATION_OWNER", id:q.id, owner:e.target.value})}
              style={{ fontSize:12.5, border:"1px solid var(--hair)", borderRadius:8, padding:"3px 8px", background:"var(--surface)", color:"var(--ink)" }}>
              {!q.owner && <option value="">—</option>}
              {salesPeopleOptions.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          ) : (
            <strong style={{ color:"var(--ink)", fontWeight:500 }}>{state?.employees.find(e=>e.id===q.owner)?.name || "—"}</strong>
          )}
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:4 }}>
          <button className="btn btn-sm btn-ghost" title={q.favorite ? "Remove from favorites" : "Mark as favorite"}
            onClick={()=>dispatch({type:"TOGGLE_QUOTATION_FAVORITE", id:q.id})}>
            <Star size={14} style={{ color: q.favorite ? "var(--gold)" : "var(--ink-soft)" }} fill={q.favorite ? "var(--gold)" : "none"} />
          </button>
          <RowActions onRemove={isAdmin ? ()=>setRemoving(true) : null} />
        </div>
      </div>

      {/* Status row: where this quotation sits in the pipeline. */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:10, marginBottom:10, flexWrap:"wrap", gap:10 }}>
        <Rail steps={["Draft","Pending Manager Approval","Sent",quotationStatusLabel("Client Accepted", role),"Approved"]}
          current={q.status === "Rejected" || q.status === "Expired" ? "Sent" : quotationStatusLabel(q.status, role)} />
        <div style={{ display:"flex", gap:6 }}>
          {q.packageTier && <Stamp tone="neutral">{q.packageTier}</Stamp>}
          <Stamp tone={quotationFeeTypeTone(q)}>{quotationFeeTypeLabel(q)}</Stamp>
        </div>
      </div>
      {q.feeType === "Government Fee" && (
        <div className="side-note" style={{marginBottom:10}}>
          <AlertTriangle size={13} style={{verticalAlign:-2, marginRight:4}}/>Government Fee quotations are for viewing and sharing as PDF only — excluded from business volume and incentive calculations, and they don't create a Sales Order, Invoice, or Job Card.
        </div>
      )}
      {q.feeType !== "Government Fee" && q.items.some(it=>it.feeType==="Government Fee") && (
        <div className="side-note" style={{marginBottom:10}}>
          <AlertTriangle size={13} style={{verticalAlign:-2, marginRight:4}}/>Includes Government Fee line items — those are pass-through charges, excluded from business volume and incentive calculations.
        </div>
      )}

      <QuotationIncentivePanel quotationId={q.id} />

      {/* Document actions: everything that works on the quotation as a whole, all in one place
          now that there's only the one (PDF) view of it — no more hunting a tab for the button
          you want. */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, flexWrap:"wrap", marginTop:4 }}>
        <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
          {editable && (editingNow ? (
            <>
              <button className="btn btn-sm" disabled={savingVisual} onClick={cancelVisualEdit}>Cancel</button>
              <button className="btn btn-sm btn-primary" disabled={savingVisual} onClick={saveVisualEdit}><Check size={13}/> {savingVisual ? "Saving…" : "Save changes"}</button>
            </>
          ) : (
            <button className="btn btn-sm" onClick={startVisualEdit}><Pencil size={13}/> Visual edit</button>
          ))}
          <button className="btn btn-sm" disabled={editingNow} onClick={()=>setCloning(true)}><Copy size={13}/> Clone as new draft</button>
          <button className="btn btn-sm" disabled={editingNow} onClick={()=>setEmailing(true)}>
            {q.emailedToClient ? <><BadgeCheck size={13}/> Emailed {fmtDate(q.emailedAt)}</> : <><Mail size={13}/> Email to customer</>}
          </button>
        </div>
        {/* Locked until the quotation has actually been approved & sent — downloading a Draft
            risks it going out before pricing/discount sign-off is final — and while a Visual
            edit is staged but unsaved, so the file always matches what's actually on record. */}
        <button className={`btn btn-sm ${justApproved ? "btn-blink" : ""}`} disabled={editingNow || downloading || q.status === "Draft"}
          title={editingNow ? "Save or cancel your changes first" : q.status === "Draft" ? "Approve & send (or submit for approval) first" : undefined}
          onClick={async ()=>{
            setJustApproved(false);
            setDownloading(true);
            try {
              const blob = await api.quotations.downloadPdf(q.id);
              downloadBlob(`Quotation-${q.id}.pdf`, blob);
            } finally {
              setDownloading(false);
            }
          }}><Download size={13}/> {downloading ? "Generating…" : "Download PDF"}</button>
      </div>
      {visualSaveError && <div className="side-note" style={{ color:"var(--danger)", marginTop:10, marginBottom:0 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{visualSaveError}</div>}
      {cloning && <CloneQuoteModal quotation={q} customerOptions={customerOptions} dispatch={dispatch} onClose={()=>setCloning(false)} onCloned={onClose} />}
      {removing && <ConfirmModal title={`Remove ${q.id}?`} body={`${q.customer} — ${q.status}. This can't be undone. Blocked if it already has a Sales Order.`}
        onConfirm={async ()=>{
          try { await dispatch({type:"DELETE_QUOTATION", id:q.id}); onClose(); }
          catch (err) { alert(err instanceof ApiError ? err.message : "Couldn't delete — please try again."); }
        }}
        onClose={()=>setRemoving(false)} />}
      {emailing && (() => {
        const tpl = emailTemplateFor(state, "quotation_email", {
          quotationId: q.id, subjectLine: cq.subject || cq.items[0]?.service || "Address Gateway",
          customer: q.customer, amount: money(total), validTill: fmtDate(q.validTill),
        }, {
          subject: `Quotation ${q.id} — ${cq.subject || cq.items[0]?.service || "Address Gateway"}`,
          body: `Dear ${q.customer},\n\nPlease find attached your quotation ${q.id} for ${money(total)}.\n\nValid until ${fmtDate(q.validTill)}.\n\nKind regards,\nAddress Gateway Business Services`,
        });
        return (
          <EmailCustomerModal
            customerName={q.customer} customerEmail={customerEmail} employees={state?.employees || []}
            defaultSubject={tpl.subject} defaultBody={tpl.body}
            dispatch={dispatch} onClose={()=>setEmailing(false)}
            onSend={({ccNames})=>dispatch({type:"MARK_EMAILED", entity:"quotation", id:q.id, customer:q.customer, cc:ccNames})}
          />
        );
      })()}

      {/* Workflow actions: moves this quotation's status forward. Hidden while a Visual edit is
          staged, so a status change can never race an unsaved content change. */}
      {editingNow && (
        <div className="side-note" style={{ marginTop:10, marginBottom:0 }}>Finish editing — save or cancel above — before changing this quotation's status.</div>
      )}
      {!editingNow && actionError && <div className="side-note" style={{ color:"var(--danger)", marginTop:10, marginBottom:0 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{actionError}</div>}
      {!editingNow && (
      <div style={{ display:"flex", gap:8, marginTop: 10, flexWrap:"wrap" }}>
        {q.status === "Draft" && (hasDiscount || !canApprove) &&
          <button className="btn btn-primary" disabled={actionBusy} onClick={()=>runAction({type:"SUBMIT_QUOTATION_FOR_APPROVAL", id:q.id})}>Submit for approval</button>}
        {q.status === "Draft" && !hasDiscount && canApprove &&
          <button className="btn btn-primary" disabled={actionBusy} onClick={()=>runAction({type:"SEND_QUOTATION", id:q.id}, { keepOpen:true, onSuccess:()=>setJustApproved(true) })}><Check size={14}/> Approve & send</button>}
        {q.status === "Pending Manager Approval" && canApprove &&
          <button className="btn btn-primary" disabled={actionBusy} onClick={()=>runAction({type:"APPROVE_QUOTATION_DISCOUNT", id:q.id, by:"Sales Manager"}, { keepOpen:true, onSuccess:()=>setJustApproved(true) })}><Check size={14}/> Approve & send</button>}
        {q.status === "Pending Manager Approval" && !canApprove &&
          <div className="side-note" style={{marginTop:0}}>Waiting on approval before this can be sent to the client.</div>}
        {q.status === "Sent" && <>
          <button className="btn" disabled={actionBusy} onClick={()=>runAction({type:"SET_QUOTATION_STATUS", id:q.id, status:"Under Negotiation"}, { keepOpen: true })}>Mark under negotiation</button>
          {q.feeType === "Government Fee" ? (
            <button className="btn btn-primary" disabled={actionBusy} onClick={()=>runAction({type:"SET_QUOTATION_STATUS", id:q.id, status:"Approved"})}>Client accepted — mark approved</button>
          ) : (
            <button className="btn btn-primary" disabled={actionBusy} onClick={()=>runAction({type:"SET_QUOTATION_STATUS", id:q.id, status:"Client Accepted"}, { keepOpen: true })}>Client accepted</button>
          )}
          <button className="btn" style={{color:"var(--danger)"}} disabled={actionBusy} onClick={async ()=>{
            if (await confirm({ title:`Mark ${q.id} rejected?`, body:"The client turned this down. The linked deal moves to Lost — this can't be undone from here.", confirmLabel:"Mark rejected" }))
              runAction({type:"SET_QUOTATION_STATUS", id:q.id, status:"Rejected"});
          }}>Mark rejected</button>
        </>}
        {q.status === "Under Negotiation" && (
          q.feeType === "Government Fee" ? (
            <button className="btn btn-primary" disabled={actionBusy} onClick={()=>runAction({type:"SET_QUOTATION_STATUS", id:q.id, status:"Approved"})}>Client accepted — mark approved</button>
          ) : (
            <button className="btn btn-primary" disabled={actionBusy} onClick={()=>runAction({type:"SET_QUOTATION_STATUS", id:q.id, status:"Client Accepted"}, { keepOpen: true })}>Client accepted</button>
          )
        )}
        {q.status === "Client Accepted" && (
          isAccountsOrAdmin(role) ? (
            <button className="btn btn-primary" disabled={actionBusy} onClick={async ()=>{
              if (await confirm({ title:`Convert ${q.id} to a Sales Order?`, body:"This creates a real Sales Order from this quotation and moves the linked deal to Won. Make sure the terms are final first.", confirmLabel:"Convert" })) {
                const r = await runAction({type:"CONVERT_TO_SALES_ORDER", quotationId:q.id});
                // salesOrderId is null for Government Fee quotations — those don't create a
                // real Sales Order, so there's nothing to navigate to or highlight.
                if (r?.salesOrderId) { onSalesOrderCreated?.(r.salesOrderId); setPage?.("orders"); }
              }
            }}>{actionBusy ? "Creating…" : "Convert Sales Order"}</button>
          ) : (
            <div className="side-note" style={{marginTop:0}}>Client accepted — now under payment process. Accounts will convert this into a sales order.</div>
          )
        )}
        {revisable && (isAdmin || canSelfServiceOwnQuotation) &&
          <button className="btn" disabled={actionBusy} onClick={()=>setRevising(true)}><Pencil size={13}/> Revise quotation</button>}
      </div>
      )}
      {revising && (
        <ConfirmModal
          title={`Revise ${q.id}?`}
          body={linkedSalesOrder
            ? `This moves it back to Draft so it can be edited and resubmitted for approval. Sales order ${linkedSalesOrder.id} (already created from this quotation) is not affected — remove or replace it separately if the terms have genuinely changed.`
            : "This moves it back to Draft so it can be edited and resubmitted for approval."}
          confirmLabel="Revise"
          onConfirm={()=>{ setRevising(false); runAction({type:"REVISE_QUOTATION", id:q.id}, { keepOpen: true }); }}
          onClose={()=>setRevising(false)}
        />
      )}

      <div style={{ borderBottom:"1px solid var(--hair)", margin:"16px 0" }} />

      {/* The document itself — exactly what the client receives, with Visual edit above turning
          it directly into an editable form in place (no separate "current view" any more). */}
      {(() => {
        const themeColors = QUOTE_THEMES[src.theme] || QUOTE_THEMES.charcoal;
        const inputStyle = { font:"inherit", color:"inherit", width:"100%" };

        // Grouped into one card per contiguous fee-type run (normally exactly two: Government Fee,
        // then Professional Fee — see addItem below, which keeps new items contiguous with their
        // own type) instead of one flat table. Plain divs with borderRadius + overflow:hidden give
        // reliable rounded corners and a clean-clipped bottom edge — a <table>'s border-collapse
        // fights border-radius on individual cells (corners don't round, a stray border line can
        // poke past them), which is why the old flat-table version never rendered a real curve.
        let lastCategory = null;
        let runningNumber = 0;
        const blocks = [];
        src.items.forEach((it, i) => {
          const isGov = isGovFeeLine(it, q.feeType);
          const bg = isGov ? GOV_FEE_BG : PROF_FEE_BG;
          const isNewBlock = !blocks.length || blocks[blocks.length - 1].isGov !== isGov;
          if (isNewBlock) {
            blocks.push({ feeType: isGov ? "Government Fee" : "Professional Fee", isGov, items: [] });
            lastCategory = null;
          }
          const block = blocks[blocks.length - 1];
          // A block always opens with SOME header — its own category text when the item has one,
          // otherwise the fee type itself ("Government Fee" / "Professional Fee") — so a Government
          // Fee section is never just an unlabeled band of rows distinguished only by background tint.
          if (isNewBlock && !it.category) {
            block.items.push({ kind: "category", label: block.feeType, key: "cat-fallback-"+i, bg });
            lastCategory = block.feeType;
          }
          if ((it.category || "") !== lastCategory && it.category) {
            block.items.push({ kind: "category", label: it.category, key: "cat-"+i, bg });
            lastCategory = it.category;
          }
          runningNumber++;
          block.items.push({ kind: "item", it, number: runningNumber, idx: i, key: "item-"+i, bg });
        });
        const hasGovItems = blocks.some(b => b.isGov);
        const hasProfItems = blocks.some(b => !b.isGov);
        const gridCols = editingNow ? "30px 1fr 64px 90px 90px 48px" : "30px 1fr 90px 90px";
        const { subtotal: pdfSubtotal, itemDiscountTotal: pdfItemDiscountTotal, discountAmount: pdfDiscountAmount, total: pdfTotal } =
          quoteTotals(src.items, src.orderDiscount, src.orderDiscountType || "amount");
        const pdfSplit = govProfSplit(src.items, q.feeType);
        const termLines = (src.terms || "").split("\n").map(t=>t.trim()).filter(Boolean);
        const noteLines = (src.notes || "").split("\n").map(t=>t.trim()).filter(Boolean);
        // Editing happens right on this same table (dashed-underline inputs in place of static
        // text) instead of swapping to a separate form — the whole point of "Visual edit" is that
        // what you're looking at while editing is the actual document, not a different-shaped form
        // you have to mentally translate back into it.
        const updateItemField = (idx, field, val) => updDraft("items", src.items.map((it,i) => i===idx ? { ...it, [field]: val } : it));
        const updateItemFields = (idx, patch) => updDraft("items", src.items.map((it,i) => i===idx ? { ...it, ...patch } : it));
        const addActivityToItem = (idx, name) => {
          const it = src.items[idx];
          const n = splitNoteLines(it.note).length + 1;
          const newNote = (it.note && it.note.trim() ? it.note.trim() + "\n" : "") + `${n} - ${name}`;
          updateItemFields(idx, { note: newNote, qty: (Number(it.qty) || 0) + 1 });
        };
        const removeItemAt = (idx) => updDraft("items", src.items.filter((_,i) => i!==idx));
        // Inserts right after the last existing item of the same fee type, keeping Government Fee
        // and Professional Fee rows in their own contiguous block instead of always tacking the
        // new row onto the very end of the whole document (where it could land in the wrong
        // section). When a document has no items of this type yet, Government Fee defaults to the
        // top and Professional Fee to the bottom, matching the usual document order.
        const addItem = (feeType) => ({ description, note, price }) => {
          const items = src.items;
          const isGov = feeType === "Government Fee";
          const newItem = { category:"", service: items[0]?.service, description, note, qty:1, price, discountPct:0, feeType };
          let lastMatchIdx = -1;
          items.forEach((it, i) => { if (isGovFeeLine(it, q.feeType) === isGov) lastMatchIdx = i; });
          const insertAt = lastMatchIdx !== -1 ? lastMatchIdx + 1 : (isGov ? 0 : items.length);
          updDraft("items", [...items.slice(0, insertAt), newItem, ...items.slice(insertAt)]);
        };

        return (
        <div>
          <div style={{ fontSize:12, color:"var(--ink-soft)", marginBottom:12 }}>{editingNow ? "Editing — changes are staged until you save." : "This is exactly what the client receives."}</div>
          {editingNow && (
            <div style={{ marginBottom:12 }}>
              <div style={{ fontSize:11, color:"var(--ink-soft)", marginBottom:6 }}>Template theme</div>
              <ThemePicker value={src.theme} onChange={(t)=>updDraft("theme", t)} />
            </div>
          )}

          <div className="doc-paper">
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:24 }}>
              <div>
                <div className="disp" style={{ fontSize:30, fontWeight:500, letterSpacing:"-.01em" }}>QUOTE</div>
                <div className="mono" style={{ fontSize:12, color:"var(--ink-soft)", marginTop:4 }}>Quote# {formatQuoteNumber(q.id)}</div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ display:"inline-block", textAlign:"right" }}><BrandLogo scale={1} /></div>
                <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:8, lineHeight:1.6 }}>
                  Address Gateway Building<br/>D Ring Road, Doha, Qatar<br/>Call: 44434912, Email : startup@addressgateway.com<br/>www.addressgateway.com
                </div>
              </div>
            </div>

            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20 }}>
              <div>
                <div style={{ fontSize:12, color:"var(--ink-soft)" }}>Quote Date :</div>
                {editingNow ? (
                  <input type="date" style={{ ...inputStyle, fontSize:13, marginTop:2, maxWidth:150 }}
                    value={(src.createdAt || daysFromNow(0)).slice(0,10)}
                    onChange={e=>updDraft("createdAt", e.target.value)} />
                ) : (
                  <div style={{ fontSize:13, marginTop:2 }}>{fmtDate(cq.createdAt || daysFromNow(0))}</div>
                )}
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:12, color:"var(--ink-soft)" }}>Bill To</div>
                <div style={{ fontSize:13.5, fontWeight:500, marginTop:2 }}>{q.customer}</div>
              </div>
            </div>

            <div style={{ fontSize:12, color:"var(--ink-soft)", marginBottom:2 }}>Subject :</div>
            {editingNow ? (
              <input style={{ ...inputStyle, fontSize:13.5, marginBottom:12 }} value={src.subject} onChange={e=>updDraft("subject", e.target.value)} placeholder="Quotation subject" />
            ) : (
              <div style={{ fontSize:13.5, marginBottom:20 }}>{src.subject || src.items[0]?.service || "Quotation"}</div>
            )}

            <QuoteItemsCard blocks={blocks} hasGovItems={hasGovItems} hasProfItems={hasProfItems} editingNow={editingNow}
              gridCols={gridCols} themeColors={themeColors} inputStyle={inputStyle} feeTypeContext={q.feeType}
              onFieldChange={updateItemField} onFieldsChange={updateItemFields} onRemove={removeItemAt} onAddActivity={addActivityToItem} onAddItem={addItem}
              govSuggestions={govSuggestions} profSuggestions={profSuggestions} />

            <QuoteTotalsCard split={pdfSplit} itemDiscountTotal={pdfItemDiscountTotal} subtotal={pdfSubtotal} discountAmount={pdfDiscountAmount} total={pdfTotal}
              editingNow={editingNow} orderDiscount={src.orderDiscount} orderDiscountType={src.orderDiscountType}
              onDiscountChange={(v)=>updDraft("orderDiscount", v)} onDiscountTypeChange={(t)=>updDraft("orderDiscountType", t)}
              themeColors={themeColors} inputStyle={inputStyle} />

            {(editingNow || noteLines.length > 0) && (
              <div style={{ marginBottom:22, paddingTop:16, borderTop:"1px solid var(--hair)" }}>
                <div style={{ fontSize:12, color:"var(--ink-soft)", marginBottom:6 }}>Notes</div>
                {editingNow ? (
                  <textarea rows={4} style={{ ...inputStyle, fontSize:12 }} value={src.notes} onChange={e=>updDraft("notes", e.target.value)} placeholder="One line per note" />
                ) : noteLines.map((n,i)=><div key={i} style={{ fontSize:12, lineHeight:1.7 }}>{n}</div>)}
              </div>
            )}

            <div style={{ fontSize:10.5, color:"var(--ink-soft)", borderTop:"1px solid var(--hair)", paddingTop:10 }}>
              {editingNow ? (
                <textarea rows={2} style={{ ...inputStyle, fontSize:10.5 }} value={src.footerNote || ""} onChange={e=>updDraft("footerNote", e.target.value)} placeholder={DEFAULT_FOOTER_NOTE} />
              ) : (src.footerNote || DEFAULT_FOOTER_NOTE)}
            </div>
          </div>

          <div className="doc-paper" style={{ marginTop:16 }}>
            {(editingNow || termLines.length > 0) && (
              <div style={{ marginBottom:24 }}>
                <div className="disp" style={{ fontSize:14, fontWeight:500, marginBottom:10, color:themeColors.heading }}>Terms & Conditions</div>
                {editingNow ? (
                  <textarea rows={5} style={{ ...inputStyle, fontSize:12 }} value={src.terms} onChange={e=>updDraft("terms", e.target.value)} placeholder="One term per line — numbered automatically" />
                ) : (
                  <ol style={{ margin:0, paddingLeft:18, fontSize:12, lineHeight:1.9 }}>
                    {termLines.map((t,i)=><li key={i}>{t}</li>)}
                  </ol>
                )}
              </div>
            )}

            <div style={{ marginBottom:24 }}>
              <div className="disp" style={{ fontSize:14, fontWeight:500, marginBottom:8, color:themeColors.heading }}>Bank Account Details</div>
              {editingNow ? (
                <textarea rows={4} style={{ ...inputStyle, fontSize:12 }} value={src.bank} onChange={e=>updDraft("bank", e.target.value)} placeholder={DEFAULT_BANK} />
              ) : (
                <div style={{ fontSize:12, lineHeight:1.8 }}>
                  {(src.bank || DEFAULT_BANK).split("\n").map((line,i)=><React.Fragment key={i}>{line}<br/></React.Fragment>)}
                </div>
              )}
            </div>

            <div style={{ fontSize:11, color:"var(--ink-soft)", lineHeight:1.7, marginBottom:28 }}>
              Disclaimer: Based on actuals. Rates might change anytime. If everything is clear and satisfactory, please feel free to sign the acceptance part below so we can immediately start the process. We look forward to assisting you with utmost professionalism as we envision a long-term working relationship with you and your company.
              <br/><br/>
              Ministry fees are subject to change and may vary depending on the time of submission and the applicable government rules and regulations in effect at that time. Approval timelines, including company formation and visa approval, are also dependent on the decisions and processing timeframes of the relevant government authorities.
            </div>

            <div className="disp" style={{ fontSize:13, fontWeight:500, marginBottom:10, color:themeColors.heading }}>ACCEPTANCE FORM:</div>
            <div style={{ fontSize:12, marginBottom:20 }}>I hereby, accept the above offer and I will endeavor to complete/submit all the required documents along with the agreed payment terms.</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"24px 40px", fontSize:12.5 }}>
              <div>Name: <span style={{ display:"inline-block", borderBottom:"1px solid var(--hair)", width:"75%" }}>&nbsp;</span></div>
              <div>Date: <span style={{ display:"inline-block", borderBottom:"1px solid var(--hair)", width:"75%" }}>&nbsp;</span></div>
              <div>Signature: <span style={{ display:"inline-block", borderBottom:"1px solid var(--hair)", width:"70%" }}>&nbsp;</span></div>
              <div>Mobile No.: <span style={{ display:"inline-block", borderBottom:"1px solid var(--hair)", width:"65%" }}>&nbsp;</span></div>
            </div>
          </div>
        </div>
        );
      })()}
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* QUOTATION TEMPLATES (ADMIN / SALES MANAGER)                             */
/* ---------------------------------------------------------------------- */

function QuotationTemplatesPage({ state, dispatch, role, glassTheme }) {
  const [tab, setTab] = useState("templates");
  const isAdmin = ADMIN_LIKE.includes(role);
  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div className="tabbar" style={{ marginBottom: 16 }}>
        <button className={`tab ${tab==="templates"?"active":""}`} onClick={()=>setTab("templates")}>Templates</button>
        <button className={`tab ${tab==="catalog"?"active":""}`} onClick={()=>setTab("catalog")}>Items catalog</button>
      </div>
      {tab === "templates" ? <QuotationTemplateEditor state={state} dispatch={dispatch} isAdmin={isAdmin} /> : <ItemCatalogManager catalog={state.itemCatalog} services={state.services} dispatch={dispatch} />}
    </div>
  );
}

function QuotationTemplateEditor({ state, dispatch, isAdmin }) {
  const [service, setService] = useState(SERVICES[0]);
  const seed = state.quotationTemplates[SERVICES[0]] || { items: [], terms: "", notes: "", subject: "", orderDiscount: 0, orderDiscountType: "amount", bank: "", footerNote: "" };
  const [subject, setSubject] = useState(seed.subject || "");
  const [items, setItems] = useState(seed.items);
  const [notes, setNotes] = useState(seed.notes || "");
  const [terms, setTerms] = useState(seed.terms || "");
  const [orderDiscount, setOrderDiscount] = useState(seed.orderDiscount || 0);
  const [orderDiscountType, setOrderDiscountType] = useState(seed.orderDiscountType || "amount");
  const [bank, setBank] = useState(seed.bank || "");
  const [footerNote, setFooterNote] = useState(seed.footerNote || "");
  const [serviceCost, setServiceCost] = useState(state.serviceCosts[SERVICES[0]] ?? 0);
  const [showNewService, setShowNewService] = useState(false);
  const [newServiceName, setNewServiceName] = useState("");
  const [removingTemplate, setRemovingTemplate] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [savingServiceCost, setSavingServiceCost] = useState(false);
  const [removingService, setRemovingService] = useState(null);
  const hasTemplate = !!state.quotationTemplates[service];
  const govSuggestions = useMemo(() => buildItemSuggestions(state.quotations || [], true), [state.quotations]);
  const profSuggestions = useMemo(() => buildItemSuggestions(state.quotations || [], false), [state.quotations]);

  const clearForm = () => {
    setItems([]); setTerms(""); setNotes(""); setSubject(""); setOrderDiscount(0); setOrderDiscountType("amount"); setBank(""); setFooterNote("");
  };

  const switchService = (s) => {
    setService(s);
    const t = state.quotationTemplates[s] || { items: [], terms: "", notes: "", subject: "", orderDiscount: 0, orderDiscountType: "amount", bank: "", footerNote: "" };
    setItems(t.items);
    setTerms(t.terms || "");
    setNotes(t.notes || "");
    setSubject(t.subject || "");
    setOrderDiscount(t.orderDiscount || 0);
    setOrderDiscountType(t.orderDiscountType || "amount");
    setBank(t.bank || "");
    setFooterNote(t.footerNote || "");
    setServiceCost(state.serviceCosts[s] ?? 0);
  };

  // --- Document rendering below mirrors QuoteDetailModal's doc-paper exactly (same grouping,
  // same grid, same inline dashed-underline editing) — a template is now edited as exactly what
  // it will produce, not a differently-shaped plain form someone has to mentally translate back
  // into a PDF. Always in "editing" mode: unlike a real quotation, a template has no locked/sent
  // state to protect — it's only ever a working draft for the next quotation built from it.
  const themeColors = QUOTE_THEMES.charcoal; // templates carry no theme of their own — every new
  // quotation built from one starts on the standard theme, same as the Quote Builder's own default.
  const inputStyle = { font:"inherit", color:"inherit", width:"100%" };

  let lastCategory = null;
  let runningNumber = 0;
  const blocks = [];
  items.forEach((it, i) => {
    const isGov = isGovFeeLine(it, "Professional Fee");
    const bg = isGov ? GOV_FEE_BG : PROF_FEE_BG;
    const isNewBlock = !blocks.length || blocks[blocks.length - 1].isGov !== isGov;
    if (isNewBlock) {
      blocks.push({ feeType: isGov ? "Government Fee" : "Professional Fee", isGov, items: [] });
      lastCategory = null;
    }
    const block = blocks[blocks.length - 1];
    // Same fallback as QuoteDetailModal: a block always opens with a header, defaulting to the fee
    // type itself when the item carries no category text of its own.
    if (isNewBlock && !it.category) {
      block.items.push({ kind: "category", label: block.feeType, key: "cat-fallback-"+i, bg });
      lastCategory = block.feeType;
    }
    if ((it.category || "") !== lastCategory && it.category) {
      block.items.push({ kind: "category", label: it.category, key: "cat-"+i, bg });
      lastCategory = it.category;
    }
    runningNumber++;
    block.items.push({ kind: "item", it, number: runningNumber, idx: i, key: "item-"+i, bg });
  });
  const hasGovItems = blocks.some(b => b.isGov);
  const hasProfItems = blocks.some(b => !b.isGov);
  const gridCols = "30px 1fr 64px 90px 90px 48px";
  const { subtotal, itemDiscountTotal, discountAmount, total } = quoteTotals(items, orderDiscount, orderDiscountType);
  const split = govProfSplit(items, "Professional Fee");

  const updateItemField = (idx, field, val) => setItems(items.map((it,i) => i===idx ? { ...it, [field]: val } : it));
  const updateItemFields = (idx, patch) => setItems(items.map((it,i) => i===idx ? { ...it, ...patch } : it));
  const addActivityToItem = (idx, name) => {
    const it = items[idx];
    const n = splitNoteLines(it.note).length + 1;
    const newNote = (it.note && it.note.trim() ? it.note.trim() + "\n" : "") + `${n} - ${name}`;
    updateItemFields(idx, { note: newNote, qty: (Number(it.qty) || 0) + 1 });
  };
  const removeItemAt = (idx) => setItems(items.filter((_,i) => i!==idx));
  const addItem = (feeType) => ({ description, note, price }) => {
    const isGov = feeType === "Government Fee";
    const newItem = { category:"", service, description, note, qty:1, price, discountPct:0, feeType };
    let lastMatchIdx = -1;
    items.forEach((it, i) => { if (isGovFeeLine(it, "Professional Fee") === isGov) lastMatchIdx = i; });
    const insertAt = lastMatchIdx !== -1 ? lastMatchIdx + 1 : (isGov ? 0 : items.length);
    setItems([...items.slice(0, insertAt), newItem, ...items.slice(insertAt)]);
  };

  return (
    <div className="agw-grid" style={{ gridTemplateColumns: "220px 1fr" }}>
      <div className="agw-card" style={{ padding: 8 }}>
        {state.services.map(s => (
          <div key={s} style={{ display:"flex", alignItems:"center", marginBottom: 4 }}>
            <button className="agw-nav-item" style={{ flex:1, color: s===service?"var(--brand)":"var(--ink)", background: s===service?"var(--brand-tint)":"transparent" }} onClick={()=>switchService(s)}>{s}</button>
            {isAdmin && <RowActions onRemove={()=>setRemovingService(s)} />}
          </div>
        ))}
        {showNewService ? (
          <div style={{ padding:8 }}>
            <input autoFocus value={newServiceName} onChange={e=>setNewServiceName(e.target.value)} placeholder="New service name" style={{ width:"100%", marginBottom:6 }} />
            <div style={{ display:"flex", gap:6 }}>
              <button className="btn btn-sm btn-primary" disabled={!newServiceName.trim()} onClick={()=>{ dispatch({type:"ADD_SERVICE_OPTION", name:newServiceName.trim()}); switchService(newServiceName.trim()); setNewServiceName(""); setShowNewService(false); }}>Add</button>
              <button className="btn btn-sm" onClick={()=>{ setShowNewService(false); setNewServiceName(""); }}>Cancel</button>
            </div>
          </div>
        ) : (
          <button className="agw-nav-item" style={{ color:"var(--brand)" }} onClick={()=>setShowNewService(true)}><Plus size={14}/> Add service</button>
        )}
      </div>

      <div>
        <div className="agw-card" style={{ marginBottom: 14 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:8, flexWrap:"wrap" }}>
            <div>
              <strong style={{ fontSize: 14 }}>{service}</strong>
              <p className="modal-sub" style={{ marginBottom:0 }}>This is exactly what a new quotation for this service starts from — edit it directly below, the same way you'd edit an actual quotation.</p>
            </div>
            <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
              <button className="btn btn-sm btn-primary" onClick={()=>setSavingTemplate(true)}><Check size={13}/> Save template</button>
              {hasTemplate && <button className="btn btn-sm btn-ghost" style={{color:"var(--danger)"}} onClick={()=>setRemovingTemplate(true)}><Trash2 size={13}/> Delete template</button>}
            </div>
          </div>
          <div className="field" style={{ maxWidth: 320, marginTop:12, marginBottom:0 }}>
            <label>Service cost (internal — what it costs Address Gateway to deliver this service, e.g. Office Space Assistance = 2,000 QAR. Not shown to the client — subtracted once per transaction from the Professional Fee to get Business Volume.)</label>
            <div style={{ display:"flex", gap:8 }}>
              <input type="number" min="0" step="0.01" value={serviceCost} onChange={e=>setServiceCost(e.target.value)} />
              <button className="btn btn-sm" onClick={()=>setSavingServiceCost(true)}>Save</button>
            </div>
          </div>
        </div>

        {savingServiceCost && (
          <ConfirmModal
            title={`Update the service cost for ${service}?`}
            body={`This changes what every future Business Volume calculation for ${service} subtracts per transaction, from now on.`}
            confirmLabel="Save"
            onConfirm={()=>{ dispatch({type:"UPDATE_SERVICE_COST", service, cost: Number(serviceCost)||0}); setSavingServiceCost(false); }}
            onClose={()=>setSavingServiceCost(false)}
          />
        )}
        {savingTemplate && (
          <ConfirmModal
            title={`Save the template for ${service}?`}
            body={hasTemplate
              ? "This overwrites the existing template for this service — every new quotation for it will start from these items, terms and notes from now on."
              : "This creates the template for this service — every new quotation for it will start from these items, terms and notes from now on."}
            confirmLabel="Save template"
            onConfirm={()=>{ dispatch({type:"UPDATE_QUOTATION_TEMPLATE", service, items, terms, notes, subject, orderDiscount, orderDiscountType, bank, footerNote}); setSavingTemplate(false); }}
            onClose={()=>setSavingTemplate(false)}
          />
        )}
        {removingTemplate && (
          <ConfirmModal
            title={`Delete the template for ${service}?`}
            body="This clears the saved items, terms and notes for this service — the service itself stays, and a new quotation for it will start blank. This can't be undone."
            confirmLabel="Delete template"
            onConfirm={()=>{ dispatch({type:"DELETE_QUOTATION_TEMPLATE", service}); clearForm(); setRemovingTemplate(false); }}
            onClose={()=>setRemovingTemplate(false)}
          />
        )}
        {removingService && (
          <ConfirmModal
            title={`Remove "${removingService}" from services?`}
            body="This removes it from the services list everywhere it's picked (leads, deals, quotations, job cards) and deletes its quotation template, checklist template and service cost. Any lead, deal, quotation or job card that already used it keeps that saved text as-is. This can't be undone."
            confirmLabel="Remove service"
            onConfirm={()=>{
              const removed = removingService;
              dispatch({type:"REMOVE_SERVICE_OPTION", name:removed});
              if (removed === service) {
                const next = state.services.find(s => s !== removed);
                if (next) switchService(next); else clearForm();
              }
              setRemovingService(null);
            }}
            onClose={()=>setRemovingService(null)}
          />
        )}

        <div className="doc-paper">
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:24 }}>
            <div>
              <div className="disp" style={{ fontSize:30, fontWeight:500, letterSpacing:"-.01em" }}>QUOTE</div>
              <div className="mono" style={{ fontSize:12, color:"var(--ink-soft)", marginTop:4 }}>Template preview — {service}</div>
            </div>
            <div style={{ textAlign:"right" }}>
              <div style={{ display:"inline-block", textAlign:"right" }}><BrandLogo scale={1} /></div>
              <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:8, lineHeight:1.6 }}>
                Address Gateway Building<br/>D Ring Road, Doha, Qatar<br/>Call: 44434912, Email : startup@addressgateway.com<br/>www.addressgateway.com
              </div>
            </div>
          </div>

          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20 }}>
            <div>
              <div style={{ fontSize:12, color:"var(--ink-soft)" }}>Quote Date :</div>
              <div style={{ fontSize:13, marginTop:2, color:"var(--ink-soft)" }}>Set automatically when used</div>
            </div>
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:12, color:"var(--ink-soft)" }}>Bill To</div>
              <div style={{ fontSize:13.5, fontWeight:500, marginTop:2, color:"var(--ink-soft)", fontStyle:"italic" }}>Customer name</div>
            </div>
          </div>

          <div style={{ fontSize:12, color:"var(--ink-soft)", marginBottom:2 }}>Subject :</div>
          <input style={{ ...inputStyle, fontSize:13.5, marginBottom:12 }} value={subject} onChange={e=>setSubject(e.target.value)} placeholder="e.g. 100% FOREIGN OWNERSHIP COMPANY FORMATION" />

          <QuoteItemsCard blocks={blocks} hasGovItems={hasGovItems} hasProfItems={hasProfItems} editingNow={true}
            gridCols={gridCols} themeColors={themeColors} inputStyle={inputStyle} feeTypeContext="Professional Fee"
            onFieldChange={updateItemField} onFieldsChange={updateItemFields} onRemove={removeItemAt} onAddActivity={addActivityToItem} onAddItem={addItem}
            govSuggestions={govSuggestions} profSuggestions={profSuggestions} />

          <QuoteTotalsCard split={split} itemDiscountTotal={itemDiscountTotal} subtotal={subtotal} discountAmount={discountAmount} total={total}
            editingNow={true} orderDiscount={orderDiscount} orderDiscountType={orderDiscountType}
            onDiscountChange={setOrderDiscount} onDiscountTypeChange={setOrderDiscountType}
            themeColors={themeColors} inputStyle={inputStyle} />

          <div style={{ marginBottom:22, paddingTop:16, borderTop:"1px solid var(--hair)" }}>
            <div style={{ fontSize:12, color:"var(--ink-soft)", marginBottom:6 }}>Notes</div>
            <textarea rows={4} style={{ ...inputStyle, fontSize:12 }} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="One line per note — e.g. Looking forward for your business..." />
          </div>

          <div style={{ fontSize:10.5, color:"var(--ink-soft)", borderTop:"1px solid var(--hair)", paddingTop:10 }}>
            <textarea rows={2} style={{ ...inputStyle, fontSize:10.5 }} value={footerNote} onChange={e=>setFooterNote(e.target.value)} placeholder={DEFAULT_FOOTER_NOTE} />
          </div>
        </div>

        <div className="doc-paper" style={{ marginTop:16 }}>
          <div style={{ marginBottom:24 }}>
            <div className="disp" style={{ fontSize:14, fontWeight:500, marginBottom:10, color:themeColors.heading }}>Terms & Conditions</div>
            <textarea rows={5} style={{ ...inputStyle, fontSize:12 }} value={terms} onChange={e=>setTerms(e.target.value)} placeholder="One term per line — numbered automatically, e.g. 100% of the Professional Fee to be paid in advance..." />
          </div>

          <div style={{ marginBottom:24 }}>
            <div className="disp" style={{ fontSize:14, fontWeight:500, marginBottom:8, color:themeColors.heading }}>Bank Account Details</div>
            <textarea rows={4} style={{ ...inputStyle, fontSize:12 }} value={bank} onChange={e=>setBank(e.target.value)} placeholder={DEFAULT_BANK} />
          </div>

          <div style={{ fontSize:11, color:"var(--ink-soft)", lineHeight:1.7, marginBottom:28 }}>
            Disclaimer: Based on actuals. Rates might change anytime. If everything is clear and satisfactory, please feel free to sign the acceptance part below so we can immediately start the process. We look forward to assisting you with utmost professionalism as we envision a long-term working relationship with you and your company.
            <br/><br/>
            Ministry fees are subject to change and may vary depending on the time of submission and the applicable government rules and regulations in effect at that time. Approval timelines, including company formation and visa approval, are also dependent on the decisions and processing timeframes of the relevant government authorities.
          </div>

          <div className="disp" style={{ fontSize:13, fontWeight:500, marginBottom:10, color:themeColors.heading }}>ACCEPTANCE FORM:</div>
          <div style={{ fontSize:12, marginBottom:20 }}>I hereby, accept the above offer and I will endeavor to complete/submit all the required documents along with the agreed payment terms.</div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"24px 40px", fontSize:12.5 }}>
            <div>Name: <span style={{ display:"inline-block", borderBottom:"1px solid var(--hair)", width:"75%" }}>&nbsp;</span></div>
            <div>Date: <span style={{ display:"inline-block", borderBottom:"1px solid var(--hair)", width:"75%" }}>&nbsp;</span></div>
            <div>Signature: <span style={{ display:"inline-block", borderBottom:"1px solid var(--hair)", width:"70%" }}>&nbsp;</span></div>
            <div>Mobile No.: <span style={{ display:"inline-block", borderBottom:"1px solid var(--hair)", width:"65%" }}>&nbsp;</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Add/edit/deactivate reusable quotation line items — the list the catalog picker in
// QuoteItemsEditor searches. Deactivating (not deleting) keeps history intact; see item_catalog
// in schema.sql for why.
function ItemCatalogManager({ catalog, services, dispatch }) {
  const blank = { name:"", description:"", note:"", feeType:"Government Fee", price:0, service:"" };
  const [editing, setEditing] = useState(null); // { id, ...fields } or null for "adding new"
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(null);

  const startEdit = (entry) => { setEditing(entry.id); setForm({ ...entry }); };
  const startAdd = () => { setEditing("new"); setForm(blank); };
  const cancel = () => { setEditing(null); setForm(blank); };

  const save = async () => {
    if (!form.name.trim() || !form.description.trim()) return;
    setSaving(true);
    try {
      const payload = { name: form.name.trim(), description: form.description.trim(), note: form.note || "", feeType: form.feeType, price: Number(form.price) || 0, service: form.service || "" };
      if (editing === "new") await dispatch({ type:"ADD_ITEM_CATALOG_ENTRY", payload });
      else await dispatch({ type:"UPDATE_ITEM_CATALOG_ENTRY", id: editing, payload });
      cancel();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="agw-card">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
        <div>
          <strong style={{ fontSize:14 }}>Items catalog</strong>
          <p className="modal-sub" style={{ marginTop:2 }}>Reusable line items — pick one instead of retyping when building a quotation. Optionally scope one to a single service; leave it blank to offer it everywhere.</p>
        </div>
        {editing === null && <button className="btn btn-sm" onClick={startAdd}><Plus size={13}/> Add item</button>}
      </div>

      {editing !== null && (
        <div className="agw-card" style={{ marginBottom:14, background:"var(--gold-tint)" }}>
          <div className="row2">
            <div className="field"><label>Name (shown in the picker)</label><input autoFocus value={form.name} onChange={e=>setForm(f=>({...f, name:e.target.value}))} placeholder="e.g. Issue New CR" /></div>
            <div className="field"><label>Fee type</label>
              <select value={form.feeType} onChange={e=>setForm(f=>({...f, feeType:e.target.value}))}>
                {FEE_TYPES.map(ft=><option key={ft}>{ft}</option>)}
              </select>
            </div>
          </div>
          <div className="field"><label>Description (goes onto the quotation line)</label><input value={form.description} onChange={e=>setForm(f=>({...f, description:e.target.value}))} placeholder="e.g. Issue New CR" /></div>
          <div className="field"><label>Note (optional)</label><textarea rows={2} value={form.note} onChange={e=>setForm(f=>({...f, note:e.target.value}))} placeholder={"e.g. 50 QAR per partner, or a numbered list —\n1 - first point\n2 - second point"} /></div>
          <div className="row2">
            <div className="field"><label>Default price (QAR)</label><input type="number" value={form.price} onChange={e=>setForm(f=>({...f, price:e.target.value}))} /></div>
            <div className="field"><label>Only show for service (optional)</label>
              <select value={form.service} onChange={e=>setForm(f=>({...f, service:e.target.value}))}>
                <option value="">All services</option>
                {services.map(s=><option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button className="btn btn-sm" onClick={cancel}>Cancel</button>
            <button className="btn btn-sm btn-primary" disabled={saving || !form.name.trim() || !form.description.trim()} onClick={save}>{saving ? "Saving…" : "Save"}</button>
          </div>
        </div>
      )}

      {catalog.length === 0 ? <Empty icon={FileText} text="No catalog items yet." /> : (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {catalog.map(c => (
            <div key={c.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
              <div style={{ flex:"1 1 200px", minWidth:0 }}>
                <div style={{ fontSize:13.5, fontWeight:500 }}>{c.name}</div>
                {c.note && <div style={{fontSize:11, color:"var(--ink-soft)"}}>{c.note}</div>}
              </div>
              <Stamp tone={c.feeType==="Government Fee" ? "neutral" : "success"}>{c.feeType}</Stamp>
              <span className="mono" style={{fontSize:13}}>{money(c.price)}</span>
              <span style={{fontSize:12.5}}>{c.service || <span style={{color:"var(--ink-soft)"}}>All services</span>}</span>
              <span style={{ marginLeft:"auto" }}><RowActions onEdit={()=>startEdit(c)} onRemove={()=>setRemoving(c)} /></span>
            </div>
          ))}
        </div>
      )}
      {removing && <ConfirmModal title={`Remove "${removing.name}"?`} body="It stays out of the catalog picker going forward — quotations that already used it are not affected."
        onConfirm={()=>dispatch({type:"REMOVE_ITEM_CATALOG_ENTRY", id:removing.id})} onClose={()=>setRemoving(null)} />}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* CUSTOMERS / KYC                                                         */
/* ---------------------------------------------------------------------- */

// The three compulsory KYC documents (see seedDefaultKycDocs, src/utils/helpers.js) every
// customer gets seeded with automatically — a customer can only reach Active status once all
// three have an expiry date filled in (enforced server-side in PATCH /customers/:id).
const COMPULSORY_KYC_TYPES = ["CR", "CP", "EC"];
const CUSTOMER_STATUSES = ["Active", "Administrative Block", "Scarified/Closed", "Pending"];
// Computed server-side (GET /customers) from whether real business exists yet — a Sales Order,
// Invoice, or Job Card — not stored, so it can never drift as those get created or removed.
const CUSTOMER_CATEGORIES = ["Address Gateway Customers", "Others"];

// A company whose CR was opened before July 1 of a given year must submit an audit for that year
// (submission window: 1 Jan - 30 Apr of that same year). Computed live from cr_opened_at — never
// stored — so the exact same rule applies to every year without touching this code again; only
// the submission status itself (customer_audits, via auditStatusFor) is persisted.
const AUDIT_CUTOFF_MONTH_DAY = "07-01"; // July 1
const auditYearFor = (date = new Date()) => date.getFullYear();
const auditRequired = (c, year = auditYearFor()) => !!c.crOpenedAt && c.type === "Company" && c.crOpenedAt < `${year}-${AUDIT_CUTOFF_MONTH_DAY}`;
const auditStatusFor = (c, year = auditYearFor()) => (c.audits || []).find(a => a.year === year)?.status || "Pending";
const auditPending = (c, year = auditYearFor()) => auditRequired(c, year) && auditStatusFor(c, year) === "Pending";
const auditWindowLabel = (year = auditYearFor()) => `1 Jan ${year} – 30 Apr ${year}`;

// Office Space renewal is just another customer_docs row (type "Office Space", expiry = the
// renewal due date) — reuses the exact same 30-day countdown/expired logic (docState) already
// built for CR/CP/EC, instead of a parallel bespoke system. Staff add/remove/renew it the same
// way they manage any other KYC document; there's deliberately no separate "is this customer on
// Office Space" flag, since having the document on file already is the manual marker.
const OFFICE_SPACE_DOC_TYPE = "Office Space";
const officeSpaceDocOf = (c) => c.docs.find(d => d.type === OFFICE_SPACE_DOC_TYPE);
const officeSpaceStateOf = (c) => { const d = officeSpaceDocOf(c); return d?.expiry ? docState(d.expiry) : null; };
const officeSpaceDue = (c) => { const st = officeSpaceStateOf(c); return !!st && st.label !== "Valid"; };

// Approximate-duplicate detection for the "Check duplicates" list below — deliberately looser than
// the backend's findDuplicateCustomer (which only blocks an exact name/phone/email match at
// creation time). Two already-existing customers entered by different people rarely match
// exactly — "Paw Pantry Pet Food" vs "PAW PANTRY PET FOOD TRADING" — so this strips common
// business-suffix words and scores what's left by edit distance, plus a same-phone/same-email
// signal for cases where the name was typed completely differently.
function normalizeForDuplicateMatch(name) {
  return (name || "")
    .toLowerCase()
    .replace(/[.,&()\-_/\\]/g, " ")
    .replace(/\b(llc|wll|w\s?l\s?l|co|company|trading|services|service|est|establishment|group|international|intl|technologies|technology|tech|solutions|holding|holdings|enterprises|enterprise|for|and|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function levenshteinDistance(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = a[i-1] === b[j-1] ? prev[j-1] : 1 + Math.min(prev[j-1], prev[j], cur[j-1]);
    prev = cur;
  }
  return prev[n];
}
function customerNameSimilarity(a, b) {
  const na = normalizeForDuplicateMatch(a), nb = normalizeForDuplicateMatch(b);
  if (na.length < 3 || nb.length < 3) return 0;
  if (na === nb) return 1;
  return 1 - levenshteinDistance(na, nb) / Math.max(na.length, nb.length);
}
const NAME_MATCH_THRESHOLD = 0.82;
const phoneTail8 = (p) => (p || "").replace(/[^\d]/g, "").slice(-8);

// Groups customers into duplicate clusters (union-find) via name similarity, matching phone
// (last 8 digits — ignores +974/974/no-prefix inconsistency), or matching email. Only clusters
// with more than one member are returned, largest first.
function findDuplicateCustomerGroups(customers) {
  const n = customers.length;
  const parent = customers.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const union = (i, j) => { const ri = find(i), rj = find(j); if (ri !== rj) parent[ri] = rj; };
  const pairReasons = new Map();

  for (let i = 0; i < n; i++) {
    const ci = customers[i];
    const phoneI = phoneTail8(ci.phone);
    const emailI = (ci.email || "").trim().toLowerCase();
    for (let j = i + 1; j < n; j++) {
      const cj = customers[j];
      let reason = null;
      const sim = customerNameSimilarity(ci.name, cj.name);
      if (sim >= NAME_MATCH_THRESHOLD) reason = `Similar name (${Math.round(sim * 100)}% match)`;
      else if (phoneI.length === 8 && phoneI === phoneTail8(cj.phone)) reason = "Same phone number";
      else if (emailI && emailI === (cj.email || "").trim().toLowerCase()) reason = "Same email address";
      if (reason) { union(i, j); pairReasons.set(`${i}-${j}`, reason); }
    }
  }

  const groups = new Map();
  for (let i = 0; i < n; i++) (groups.get(find(i)) || groups.set(find(i), []).get(find(i))).push(i);

  return [...groups.values()]
    .filter((idxs) => idxs.length > 1)
    .map((idxs) => {
      const reasons = new Set();
      for (let a = 0; a < idxs.length; a++) for (let b = a + 1; b < idxs.length; b++) {
        const key = pairReasons.get(`${idxs[a]}-${idxs[b]}`);
        if (key) reasons.add(key);
      }
      return { members: idxs.map((i) => customers[i]), reasons: [...reasons] };
    })
    .sort((a, b) => b.members.length - a.members.length);
}

const EXPIRY_FILTERS = [
  { key:"", label:"Any expiry" },
  { key:"expired", label:"Expired" },
  { key:"week1", label:"Expiring within 1 week" },
  { key:"week2", label:"Expiring within 2 weeks" },
  { key:"month1", label:"Expiring within 1 month" },
];
const daysUntil = (expiry) => Math.ceil((new Date(expiry) - new Date()) / 86400000);
function matchesExpiryFilter(customer, filterKey) {
  if (!filterKey) return true;
  const allDocs = [...customer.docs, ...customer.employees.flatMap(e=>e.docs)];
  return allDocs.some(d => {
    const days = daysUntil(d.expiry);
    if (filterKey === "expired") return days < 0;
    if (filterKey === "week1") return days >= 0 && days <= 7;
    if (filterKey === "week2") return days >= 0 && days <= 14;
    if (filterKey === "month1") return days >= 0 && days <= 30;
    return true;
  });
}

// Its own sidebar page (Customer & KYC > Onboarding) rather than a button buried in the Customers
// list toolbar — a blank, customer-independent Data Collection Form, for printing and collecting
// a prospect's details by hand before they're even entered in the CRM (the old paper-form use
// case this whole feature replaces). Click either card to download that type's blank PDF.
function OnboardingTemplatesPage({ glassTheme } = {}) {
  const [downloading, setDownloading] = useState(null);

  const download = async (formType) => {
    if (downloading) return;
    setDownloading(formType);
    try {
      const blob = await api.customers.downloadOnboardingTemplate(formType);
      downloadBlob(`${formType.replace(/[^a-z0-9]+/gi, "-")}-Blank-Form.pdf`, blob);
    } finally {
      setDownloading(null);
    }
  };

  const cards = [
    { type: "Company Formation", icon: Building2, desc: "Preferred company names, business activities, capital & legal status, partners' shares and contact details, and visa details." },
    { type: "E-commerce License", icon: ShoppingCart, desc: "Same sections as Company Formation, minus Visa Details — visas aren't part of an e-commerce license application." },
  ];

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <p className="modal-sub" style={{ marginTop:0, marginBottom:16 }}>
        A blank Data Collection Form — no customer record needed. Click a card below to download and print it, ready to fill in by hand with a prospect before they're even entered in the CRM.
      </p>
      <div className="agw-grid" style={{ gridTemplateColumns:"repeat(2,1fr)" }}>
        {cards.map(c => (
          <div key={c.type} className="agw-card" style={{ cursor: downloading ? "default" : "pointer" }} onClick={()=>download(c.type)}>
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
              <div style={{ width:40, height:40, borderRadius:10, background:"var(--brand-tint)", color:"var(--brand)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                <c.icon size={20}/>
              </div>
              <strong style={{ fontSize:15 }}>{c.type}</strong>
            </div>
            <p style={{ fontSize:12.5, color:"var(--ink-soft)", marginBottom:14 }}>{c.desc}</p>
            <button className="btn btn-primary btn-sm" disabled={!!downloading} onClick={(e)=>{ e.stopPropagation(); download(c.type); }}>
              <Download size={13}/> {downloading===c.type ? "Generating…" : "Download blank form"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function CustomersPage({ state, dispatch, role, userId, expiryFilterRequest, onExpiryFilterRequestHandled, initialCategoryFilter, setPage, onViewQuotation, glassTheme, highlightId, onHighlightHandled }) {
  const [view, setView] = useState("table");
  const [openId, setOpenId] = useState(null);
  // Derived, not a frozen snapshot — see the identical fix on JobsPage/QuotationsPage: in-modal
  // actions (doc/employee edits) refresh state.customers, and the modal needs to reflect that live.
  const open = openId ? state.customers.find(c => c.id === openId) : null;
  // Arriving here via onViewCustomer (a customer link clicked from a quotation, invoice, deal,
  // ...) opens that customer's detail view directly, same as a row click would.
  useEffect(() => {
    if (!highlightId) return;
    setOpenId(highlightId);
    onHighlightHandled?.();
  }, [highlightId]);
  const [query, setQuery] = useState("");
  const [sizeFilter, setSizeFilter] = useState("");
  const [expiryFilter, setExpiryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [letterFilter, setLetterFilter] = useState("");
  // Collapsed by default — the dropdown filters and A-Z row stay out of the way until asked for,
  // rather than permanently taking up a row above the list.
  const [showFilters, setShowFilters] = useState(false);
  // One-shot: arriving here from the Dashboard's expiry watchlist "View all customers" applies
  // its Expired filter, then clears the request so it doesn't reapply on a later, unrelated visit.
  useEffect(() => {
    if (!expiryFilterRequest) return;
    setExpiryFilter(expiryFilterRequest);
    onExpiryFilterRequestHandled?.();
  }, [expiryFilterRequest]);
  // Which of the three "Customer & KYC" sidebar entries got clicked (Address Gateway / Others /
  // All Customers) sets the starting Category filter — each is its own nav key, so switching
  // between them remounts this page fresh with a different initialCategoryFilter. Falls back to
  // "Address Gateway Customers" (the day-to-day working set) for any other caller.
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter ?? "Address Gateway Customers");
  const [salesPersonFilter, setSalesPersonFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editCustomer, setEditCustomer] = useState(null);
  const [removeCustomer, setRemoveCustomer] = useState(null);
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [officeSpaceFor, setOfficeSpaceFor] = useState(null);
  const isAdmin = ADMIN_LIKE.includes(role);
  // Ops Manager can update a customer's profile alongside Admin-tier (services KYC/onboarding
  // across every client operationally, not just ones they personally sourced) — Delete stays
  // Admin-tier only regardless of role, since that's destructive and touches KYC records other
  // people rely on (also enforced server-side: PATCH allows admin_like+ops_manager, DELETE admin_like only).
  // An explicit can_edit grant on the Customers module (Module Access) also qualifies, and so does
  // simply being this customer's own owner — "respective customers only", same as leads/deals/
  // quotations already work for a plain sales_exec — see requireRoleOrModuleEditOrOwnCustomer on
  // the backend PATCH routes for the matching server-side check.
  const canEditCustomer = (c) => isAdmin || role === "ops_manager" || role === "ops_member" || role === "pro_head" || role === "pro" || !!state.myModulePermissions?.customers?.canEdit || (!!c.ownerId && c.ownerId === userId);
  // Visibility (a sales_exec only sees their own customers) is enforced server-side in
  // GET /customers, since that's the only place with enough data to derive ownership correctly —
  // /leads itself is already scoped to the requesting user for a sales_exec, so state.leads here
  // never contains enough to figure out who owns someone else's customer. Ops Manager is the one
  // exception that sees every customer (also enforced server-side), same as their Job Cards access.
  const visibleCustomers = state.customers;

  // Mirrors GET /customers's own canSeeAll — everyone else only ever sees their own customers
  // (scoped server-side), so a Sales Person filter would just be a list of one for them.
  const canSeeAllCustomers = isAdmin || role === "viewer" || role === "sales_manager" || role === "ops_manager" || role === "ops_member" || role === "pro_head" || !!state.myModulePermissions?.customers?.canEdit;
  const salesPersonOptions = canSeeAllCustomers ? [...new Set(visibleCustomers.map(c => c.salesPerson).filter(Boolean))].sort() : [];

  const filtered = visibleCustomers.filter(c => {
    const haystack = [c.name, c.contact, c.phone, c.email].filter(Boolean).join(" ").toLowerCase();
    return haystack.includes(query.trim().toLowerCase()) && (!sizeFilter || c.companySize === sizeFilter) && matchesExpiryFilter(c, expiryFilter)
      && (!statusFilter || c.status === statusFilter) && (!letterFilter || c.name.trim().toUpperCase().startsWith(letterFilter))
      && (!categoryFilter || c.category === categoryFilter) && (!salesPersonFilter || c.salesPerson === salesPersonFilter);
  });
  const pg = usePagination(filtered);
  const kycDocOf = (c, type) => c.docs.find(d => d.type === type);
  const customerStatusTone = { Active:"success", "Administrative Block":"warning", "Scarified/Closed":"danger", Pending:"neutral" };
  // Category isn't counted here — it always starts on a real value (the sidebar entry clicked to
  // get here), not "no filter", so counting it would make the badge show 1 even freshly arrived.
  const activeFilterCount = [sizeFilter, expiryFilter, statusFilter, salesPersonFilter, letterFilter].filter(Boolean).length;

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      {open ? (
        // Opening a customer switches this page into a detail view in place of the list —
        // never a modal stacked over whatever's already open (a quotation, another customer,
        // ...). See onViewCustomer in App() for how other pages jump straight here.
        <CustomerDetailModal customer={open} state={state} dispatch={dispatch} role={role} userId={userId} setPage={setPage} onViewQuotation={onViewQuotation} onClose={()=>setOpenId(null)} />
      ) : (<>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, marginBottom: 14, flexWrap:"wrap" }}>
        <div style={{ display:"flex", gap:8, flex:1, flexWrap:"wrap" }}>
          <div style={{ position:"relative", maxWidth: 320, flex:1, minWidth:200 }}>
            <Search size={15} style={{ position:"absolute", left:12, top:11, color:"var(--ink-soft)" }} />
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search customers by name, contact, phone or email"
              style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"9px 12px 9px 34px", fontSize:13.5, background:"var(--surface)" }} />
          </div>
          <button type="button" className={`btn btn-sm ${showFilters || activeFilterCount>0 ? "btn-primary" : ""}`} onClick={()=>setShowFilters(v=>!v)}>
            <SlidersHorizontal size={13}/> Filters{activeFilterCount>0 ? ` (${activeFilterCount})` : ""}
          </button>
        </div>
        <div style={{ display:"flex", gap:8 }}>
          <button className="btn btn-sm" onClick={()=>exportCSV("customers-kyc.csv",
            ["Customer ID","Customer","Sales Person","Type","Contact","Phone","Contact Mobile","Landline","Email","Address","Company Size","Status",
             "CR Number","CR Expiry","CP Number","CP Expiry","EC Number","EC Expiry","Cloud Folder Link","Created","KYC Status","CR Opened","Auditing","Office Space Renewal","Category"],
            filtered.map(c=>{
              const flagged = [...c.docs, ...c.employees.flatMap(e=>e.docs)].filter(d => docState(d.expiry).label !== "Valid").length;
              const doc = (type) => kycDocOf(c, type) || {};
              const numWithPrefix = (type) => doc(type).number ? `${type}-${doc(type).number}` : "";
              const officeSpace = officeSpaceDocOf(c);
              return [c.id, c.name, c.salesPerson||"", c.type||"", c.contact||"", c.phone||"", c.contactMobile||"", c.landline||"", c.email||"", c.address||"", c.companySize||"", c.status,
                numWithPrefix("CR"), doc("CR").expiry||"", numWithPrefix("CP"), doc("CP").expiry||"", numWithPrefix("EC"), doc("EC").expiry||"",
                c.cloudLink||"", c.createdAt, flagged>0?`${flagged} flagged`:"Clear", c.crOpenedAt||"", auditRequired(c) ? auditStatusFor(c) : "—",
                officeSpace?.expiry || "", c.category];
            }))}>
            <Download size={13}/> Export
          </button>
          {isAdmin && <button className="btn btn-sm" onClick={()=>setShowDuplicates(true)}><Copy size={13}/> Check duplicates</button>}
          {role !== "viewer" && <button className="btn btn-primary" onClick={()=>setShowAdd(true)}><Plus size={15}/> New customer</button>}
        </div>
      </div>

      {showFilters && (<>
      <div style={{ display:"flex", gap:8, marginBottom: 14, flexWrap:"wrap" }}>
        <select value={sizeFilter} onChange={e=>setSizeFilter(e.target.value)} style={{ maxWidth:190 }}>
          <option value="">All company sizes</option>
          {COMPANY_SIZES.map(s=><option key={s}>{s}</option>)}
        </select>
        <select value={expiryFilter} onChange={e=>setExpiryFilter(e.target.value)} style={{ maxWidth:210 }}>
          {EXPIRY_FILTERS.map(f=><option key={f.key} value={f.key}>{f.label}</option>)}
        </select>
        <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} style={{ maxWidth:190 }}>
          <option value="">All statuses</option>
          {CUSTOMER_STATUSES.map(s=><option key={s} value={s}>{s}</option>)}
        </select>
        <select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} style={{ maxWidth:220 }}>
          <option value="">All customers</option>
          {CUSTOMER_CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}
        </select>
        {canSeeAllCustomers && (
          <select value={salesPersonFilter} onChange={e=>setSalesPersonFilter(e.target.value)} style={{ maxWidth:200 }}>
            <option value="">All sales persons</option>
            {salesPersonOptions.map(sp=><option key={sp} value={sp}>{sp}</option>)}
          </select>
        )}
      </div>

      <div style={{ display:"flex", gap:4, marginBottom: 14, flexWrap:"wrap" }}>
        <button className={`pill ${!letterFilter?"active":""}`} style={{ cursor:"pointer", border:"1px solid var(--hair)", background: !letterFilter?"var(--brand)":"var(--surface)", color: !letterFilter?"#fff":"var(--ink)" }} onClick={()=>setLetterFilter("")}>All</button>
        {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map(l => (
          <button key={l} className="pill" style={{ cursor:"pointer", border:"1px solid var(--hair)", width:26, textAlign:"center", padding:"5px 0",
            background: letterFilter===l?"var(--brand)":"var(--surface)", color: letterFilter===l?"#fff":"var(--ink)" }}
            onClick={()=>setLetterFilter(letterFilter===l?"":l)}>{l}</button>
        ))}
      </div>
      </>)}

      <div className="tabbar" style={{ marginBottom: 14 }}>
        <button className={`tab ${view==="table"?"active":""}`} onClick={()=>setView("table")}>Table</button>
        <button className={`tab ${view==="card"?"active":""}`} onClick={()=>setView("card")}>Card</button>
      </div>

      {view === "table" && (
        <div className="agw-card" style={{ padding: 0 }}>
          {filtered.length === 0 ? (
            visibleCustomers.length === 0
              ? <Empty icon={UserCheck} text="No customers yet — add one directly, or they'll appear once a quotation converts to a sales order." />
              : <Empty icon={Search} text="No customers match these filters." />
          ) : (
          <div style={{ overflowX:"auto" }}>
          <table className="agw-table" style={{ minWidth: 1580 }}>
            <thead><tr><th>#</th><th>Customer</th><th>Sales Person</th><th>Created</th><th>Contact</th><th>Phone</th><th>Email</th><th>Company size</th><th>Status</th><th>CR</th><th>CP</th><th>EC</th><th>KYC</th><th>Auditing</th><th>Office Space</th><th>Category</th><th></th></tr></thead>
            <tbody>
              {pg.pageRows.map((c, i) => {
                const flagged = [...c.docs, ...c.employees.flatMap(e=>e.docs)].filter(d => docState(d.expiry).label !== "Valid").length;
                return (
                  <tr key={c.id} onClick={()=>setOpenId(c.id)}>
                    <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{pg.start + i + 1}</td>
                    <td>{c.name}
                      <div className="mono" style={{fontSize:11,color:"var(--ink-soft)"}}>{c.id}</div>
                    </td>
                    <td style={{fontSize:12.5}}>{c.salesPerson || "—"}</td>
                    <td className="mono" style={{fontSize:12}}>{fmtDate(c.createdAt)}</td>
                    <td>{c.contact || "—"}</td>
                    <td className="mono" style={{fontSize:12}}>{c.phone || "—"}</td>
                    <td style={{fontSize:12.5}}>{c.email || "—"}</td>
                    <td>{c.companySize || "—"}</td>
                    <td><Stamp tone={customerStatusTone[c.status] || "neutral"}>{c.status}</Stamp></td>
                    {COMPULSORY_KYC_TYPES.map(type => {
                      const d = kycDocOf(c, type);
                      const st = d?.expiry ? docState(d.expiry) : { label:"Missing", cls:"stamp-warning" };
                      return <td key={type} style={{fontSize:11.5}}>
                        <div className="mono">{d?.number ? `${type}-${d.number}` : "—"}</div>
                        <div style={{marginTop:3}}><Stamp tone={st.cls.replace("stamp-","")}>{d?.expiry ? fmtDate(d.expiry) : st.label}</Stamp></div>
                      </td>;
                    })}
                    <td>{flagged > 0 ? <Stamp tone="warning">{flagged} flagged</Stamp> : <Stamp tone="success">Clear</Stamp>}</td>
                    <td>{auditPending(c) ? <Stamp tone="danger">Auditing pending</Stamp> : (auditRequired(c) ? <Stamp tone="success">{auditStatusFor(c)}</Stamp> : "—")}</td>
                    <td>
                      <div style={{display:"flex",alignItems:"center",gap:6}}>
                        {(() => { const st = officeSpaceStateOf(c); return st ? <Stamp tone={st.cls.replace("stamp-","")}>{st.label}</Stamp> : "—"; })()}
                        {canEditCustomer(c) && <button className="btn btn-sm btn-ghost" style={{padding:4}} title="Mark Office Space" onClick={e=>{e.stopPropagation(); setOfficeSpaceFor(c);}}><Building2 size={13}/></button>}
                      </div>
                    </td>
                    <td><Stamp tone={c.category==="Address Gateway Customers"?"success":"neutral"}>{c.category}</Stamp></td>
                    <td><RowActions onEdit={canEditCustomer(c) ? ()=>setEditCustomer(c) : null} onRemove={isAdmin ? ()=>setRemoveCustomer(c) : null} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>)}
          <PaginationBar {...pg} />
        </div>
      )}

      {view === "card" && (
      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
        {filtered.map(c => {
          const flagged = [...c.docs, ...c.employees.flatMap(e=>e.docs)].filter(d => docState(d.expiry).label !== "Valid").length;
          return (
            <div className="agw-card" key={c.id} style={{ cursor:"pointer" }} onClick={()=>setOpenId(c.id)}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                <div>
                  <strong style={{ fontSize: 14.5 }}>{c.name}</strong>
                  <div className="mono" style={{ fontSize:11, color:"var(--ink-soft)" }}>{c.id}</div>
                  <div style={{ fontSize:12, color:"var(--ink-soft)", marginTop:2 }}>{c.contact || "—"} · {c.phone || "no phone on file"}</div>
                  {c.salesPerson && <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:2 }}>Sales person: {c.salesPerson}</div>}
                  <div style={{ marginTop:6, display:"flex", gap:6, flexWrap:"wrap" }}>
                    {c.companySize && <span className="pill">{c.companySize}</span>}
                    <span className="pill" style={c.category==="Address Gateway Customers"?{background:"var(--success-tint)",color:"var(--success)"}:undefined}>{c.category}</span>
                  </div>
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <Stamp tone={customerStatusTone[c.status] || "neutral"}>{c.status}</Stamp>
                  {flagged > 0 ? <Stamp tone="warning">{flagged} doc{flagged>1?"s":""} flagged</Stamp> : <Stamp tone="success">KYC clear</Stamp>}
                  {auditPending(c) && <Stamp tone="danger">Auditing pending</Stamp>}
                  {officeSpaceDue(c) && <Stamp tone="danger">Office Space: {officeSpaceStateOf(c).label}</Stamp>}
                  {canEditCustomer(c) && <button className="btn btn-sm btn-ghost" style={{padding:4}} title="Mark Office Space" onClick={e=>{e.stopPropagation(); setOfficeSpaceFor(c);}}><Building2 size={13}/></button>}
                  <RowActions onEdit={canEditCustomer(c) ? ()=>setEditCustomer(c) : null} onRemove={isAdmin ? ()=>setRemoveCustomer(c) : null} />
                </div>
              </div>
              <div style={{ display:"flex", gap:6, marginTop: 12, flexWrap:"wrap" }}>
                {[...c.docs].sort((a,b) => {
                  const ia = COMPULSORY_KYC_TYPES.indexOf(a.type), ib = COMPULSORY_KYC_TYPES.indexOf(b.type);
                  if (ia===-1 && ib===-1) return 0;
                  if (ia===-1) return 1;
                  if (ib===-1) return -1;
                  return ia-ib;
                }).map(d => {
                  const st = d.expiry ? docState(d.expiry) : { label:"Missing" };
                  return <span key={d.id} className="pill" style={{ background: "var(--page)" }}>{d.type}: <span style={{color: st.label==="Valid"?"var(--success)":st.label==="Expired"?"var(--danger)":"var(--warning)"}}>{st.label}</span></span>;
                })}
                {c.docs.length===0 && <span className="pill">No KYC documents yet</span>}
              </div>
            </div>
          );
        })}
        {filtered.length===0 && visibleCustomers.length>0 && <Empty icon={Search} text="No customers match these filters." />}
        {visibleCustomers.length===0 && <Empty icon={UserCheck} text="No customers yet — add one directly, or they'll appear once a quotation converts to a sales order." />}
      </div>
      )}
      </>
      )}
      {editCustomer && <NewCustomerModal customer={editCustomer} dispatch={dispatch} onClose={()=>setEditCustomer(null)} />}
      {removeCustomer && <ConfirmModal title={`Remove ${removeCustomer.name}?`} body="This deletes the customer profile, their KYC documents, and any employee records on file. This can't be undone." onConfirm={()=>dispatch({type:"DELETE_CUSTOMER", id:removeCustomer.id})} onClose={()=>setRemoveCustomer(null)} />}
      {/* A brand-new customer has no Sales Order/Invoice/Job Card yet, so it computes as "Others" —
          clearing the category filter on create means it doesn't immediately vanish behind the
          "Address Gateway Customers" default the moment it's saved. */}
      {showAdd && <NewCustomerModal dispatch={dispatch} onClose={()=>setShowAdd(false)} onCreated={()=>setCategoryFilter("")} />}
      {showDuplicates && <DuplicateCustomersModal state={state} dispatch={dispatch} onClose={()=>setShowDuplicates(false)} />}
      {officeSpaceFor && <OfficeSpaceModal customer={officeSpaceFor} dispatch={dispatch} onClose={()=>setOfficeSpaceFor(null)} />}
    </div>
  );
}

const COMPANY_SIZES = ["Up to 10 Employees", "Up to 30 Employees", "Up to 100 Employees", "Up to 200 Employees"];

function NewCustomerModal({ dispatch, onClose, onCreated, customer=null }) {
  const isEdit = !!customer;
  const [form, setForm] = useState(customer
    ? { name: customer.name, type: customer.type || "Company", contact: customer.contact || "", phone: customer.phone || "", landline: customer.landline || "", contactMobile: customer.contactMobile || "", email: customer.email || "", address: customer.address || "", companySize: customer.companySize || "", crOpenedAt: customer.crOpenedAt || "" }
    : { name: "", type: "Company", contact: "", phone: "", landline: "", contactMobile: "", email: "", address: "", companySize: "", crOpenedAt: "" });
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  // Not fire-and-forget: a rejected dispatch was previously swallowed silently while the modal
  // closed anyway, making a failed create/save look identical to a successful one.
  const handleSave = async () => {
    setSaving(true);
    setSaveError("");
    try {
      if (isEdit) {
        await dispatch({ type:"UPDATE_CUSTOMER", id: customer.id, payload: form });
      } else {
        await dispatch({ type:"ADD_CUSTOMER", payload: form });
      }
      onClose();
      if (onCreated) onCreated(form.name.trim());
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title={isEdit ? "Edit customer" : "New customer"} sub={isEdit ? "Update this customer's profile." : "Create a customer profile — KYC documents can be added afterward."} onClose={onClose}>
      <div className="field"><label>Company / customer name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Company or individual name" autoFocus /></div>
      <div className="row2">
        <div className="field"><label>Type</label>
          <select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>
            <option>Company</option><option>Individual</option>
          </select>
        </div>
        <div className="field"><label>Contact person name</label><input value={form.contact} onChange={e=>setForm({...form,contact:e.target.value})} placeholder="Optional" /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Contact person mobile</label><input value={form.contactMobile} onChange={e=>setForm({...form,contactMobile:e.target.value})} placeholder="+974 ..." /></div>
        <div className="field"><label>Landline number</label><input value={form.landline} onChange={e=>setForm({...form,landline:e.target.value})} placeholder="Optional" /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Phone</label><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+974 ..." /></div>
        <div className="field"><label>Email</label><input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="Optional" /></div>
      </div>
      <div className="field"><label>Full address (shown on quotations)</label><textarea rows={2} value={form.address} onChange={e=>setForm({...form,address:e.target.value})} placeholder="Optional — building, street, area, city, country" /></div>
      {form.type === "Company" && (
        <div className="row2">
          <div className="field"><label>Company size (KYC category)</label>
            <select value={form.companySize} onChange={e=>setForm({...form,companySize:e.target.value})}>
              <option value="">Not specified</option>
              {COMPANY_SIZES.map(s=><option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="field"><label>CR opened date</label>
            <input type="date" value={form.crOpenedAt} onChange={e=>setForm({...form,crOpenedAt:e.target.value})} />
          </div>
        </div>
      )}
      {saveError && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving || !form.name.trim()} onClick={handleSave}>
          {saving ? "Saving…" : isEdit ? "Save changes" : "Create customer"}
        </button>
      </div>
    </Modal>
  );
}

// One-click marking from the Customers table/card view, without going through the full "Add KYC
// document" form (type picker, number field, ...) — this is just the renewal date, since that's
// the only thing the Office Space reminder actually needs. Still the same customer_docs row under
// the hood (type "Office Space"), so it shows up identically everywhere else that reads it.
function OfficeSpaceModal({ customer: c, dispatch, onClose }) {
  const existing = officeSpaceDocOf(c);
  const [date, setDate] = useState(existing?.expiry || daysFromNow(365));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      if (existing) await dispatch({ type:"UPDATE_KYC_DOC", customerId:c.id, docId:existing.id, payload:{ type:OFFICE_SPACE_DOC_TYPE, number:existing.number||"", expiry:date } });
      else await dispatch({ type:"ADD_KYC_DOC", customerId:c.id, doc:{ type:OFFICE_SPACE_DOC_TYPE, number:"", expiry:date } });
      onClose();
    } finally { setSaving(false); }
  };
  const removeMarking = async () => {
    if (!existing) return;
    setSaving(true);
    try { await dispatch({ type:"DELETE_KYC_DOC", customerId:c.id, docId:existing.id }); onClose(); } finally { setSaving(false); }
  };

  return (
    <Modal title="Office Space renewal" sub={c.name} onClose={onClose}>
      {existing && (
        <div className="side-note" style={{ marginTop:0 }}>
          Currently marked — {docState(existing.expiry).label}.
        </div>
      )}
      <div className="field"><label>Renewal date</label><input type="date" value={date} onChange={e=>setDate(e.target.value)} autoFocus /></div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop: 16 }}>
        {existing
          ? <button className="btn btn-sm" style={{ color:"var(--danger)" }} disabled={saving} onClick={removeMarking}>Remove marking</button>
          : <span />}
        <div style={{ display:"flex", gap:8 }}>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving…" : existing ? "Save" : "Mark Office Space"}</button>
        </div>
      </div>
    </Modal>
  );
}

function CustomerDetailModal({ customer: c, state, dispatch, role, userId, setPage, onViewQuotation, onClose }) {
  const isAdmin = ADMIN_LIKE.includes(role);
  // Same gate as the Customers list's own Edit action (and PATCH /customers/:id itself) — lets
  // this detail view's "Edit profile" button open the identical form, without needing to go back
  // to the list just to change a phone number or address. Also lets this customer's own owner
  // edit it — "respective customers only", same as leads/deals/quotations already work for a
  // plain sales_exec.
  const canEditCustomer = isAdmin || role === "ops_manager" || role === "ops_member" || role === "pro_head" || role === "pro" || !!state.myModulePermissions?.customers?.canEdit || (!!c.ownerId && c.ownerId === userId);
  const [tab, setTab] = useState("dashboard");
  const [editingProfile, setEditingProfile] = useState(false);
  const [creatingDeal, setCreatingDeal] = useState(false);
  const [quoteFor, setQuoteFor] = useState(null);
  const [merging, setMerging] = useState(false);
  const [markingOfficeSpace, setMarkingOfficeSpace] = useState(false);
  const [auditSaveError, setAuditSaveError] = useState("");
  const blankDoc = { type: "Passport", number: "", expiry: daysFromNow(365) };
  const [doc, setDoc] = useState(blankDoc);
  const [removeDoc, setRemoveDoc] = useState(null);
  // Editing an existing document (CR/CP/EC/Office Space/Other) happens right in its table row —
  // just the Number and Expiry, since the type is fixed once added and nothing here is a file
  // upload. The "Add KYC document" card below stays add-only, no more doubling as an edit form.
  const [inlineEditDocId, setInlineEditDocId] = useState(null);
  const [inlineEditValues, setInlineEditValues] = useState({ number:"", expiry:"" });

  const [showAddEmp, setShowAddEmp] = useState(false);
  const [empForm, setEmpForm] = useState({ name:"", designation:"" });
  const [empEditingId, setEmpEditingId] = useState(null);
  const [removeEmp, setRemoveEmp] = useState(null);

  const blankEmpDoc = { type: "Qatar ID", number: "", expiry: daysFromNow(365), cloudLink: "" };
  const [docForEmp, setDocForEmp] = useState(null);
  const [empDocEditingId, setEmpDocEditingId] = useState(null);
  const [empDoc, setEmpDoc] = useState(blankEmpDoc);
  const [removeEmpDoc, setRemoveEmpDoc] = useState(null);

  const cancelEditDoc = () => { setDoc(blankDoc); };
  // CR/CL/EC need an expiry before they can be saved — a customer can't reach Active without one
  // (see PATCH /customers/:id) — everything else stays optional, same as before this existed.
  const isCompulsoryDocType = COMPULSORY_KYC_TYPES.includes(doc.type);
  const docTypeChoice = isCompulsoryDocType ? doc.type : (doc.type === OFFICE_SPACE_DOC_TYPE ? OFFICE_SPACE_DOC_TYPE : "Other");
  const canSaveDoc = doc.type.trim() && (!isCompulsoryDocType || doc.expiry);
  const saveDoc = () => {
    if (!canSaveDoc) return;
    dispatch({ type:"ADD_KYC_DOC", customerId:c.id, doc });
    cancelEditDoc();
  };

  const startInlineEditDoc = (d) => { setInlineEditDocId(d.id); setInlineEditValues({ number:d.number||"", expiry:d.expiry||"" }); };
  const cancelInlineEditDoc = () => { setInlineEditDocId(null); };
  const canSaveInlineEditDoc = (d) => !COMPULSORY_KYC_TYPES.includes(d.type) || inlineEditValues.expiry;
  const saveInlineEditDoc = (d) => {
    if (!canSaveInlineEditDoc(d)) return;
    dispatch({ type:"UPDATE_KYC_DOC", customerId:c.id, docId:d.id, payload:{ type:d.type, number:inlineEditValues.number, expiry:inlineEditValues.expiry } });
    cancelInlineEditDoc();
  };

  const startEditEmp = (emp) => { setEmpEditingId(emp.id); setEmpForm({ name:emp.name, designation:emp.designation||"" }); setShowAddEmp(true); };
  const cancelEditEmp = () => { setEmpEditingId(null); setEmpForm({ name:"", designation:"" }); setShowAddEmp(false); };
  const saveEmp = () => {
    if (empEditingId) dispatch({ type:"UPDATE_CUSTOMER_EMPLOYEE", customerId:c.id, employeeId:empEditingId, payload:empForm });
    else dispatch({ type:"ADD_CUSTOMER_EMPLOYEE", customerId:c.id, employee:empForm });
    cancelEditEmp();
  };

  const startEditEmpDoc = (empId, d) => { setDocForEmp(empId); setEmpDocEditingId(d.id); setEmpDoc({ type:d.type, number:d.number, expiry:d.expiry, cloudLink:d.cloudLink||"" }); };
  const cancelEditEmpDoc = () => { setDocForEmp(null); setEmpDocEditingId(null); setEmpDoc(blankEmpDoc); };
  const saveEmpDoc = (empId) => {
    if (empDocEditingId) dispatch({ type:"UPDATE_CUSTOMER_EMPLOYEE_DOC", customerId:c.id, employeeId:empId, docId:empDocEditingId, payload:empDoc });
    else dispatch({ type:"ADD_CUSTOMER_EMPLOYEE_DOC", customerId:c.id, employeeId:empId, doc:empDoc });
    cancelEditEmpDoc();
  };
  const startAddEmpDoc = (empId) => { setDocForEmp(empId); setEmpDocEditingId(null); setEmpDoc(blankEmpDoc); };
  const toggleAddEmpDoc = (empId) => {
    if (docForEmp === empId && !empDocEditingId) cancelEditEmpDoc();
    else startAddEmpDoc(empId);
  };

  const [emailingCustomer, setEmailingCustomer] = useState(false);

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose} style={{ paddingLeft: 4, marginBottom: 8 }}>
          <ChevronLeft size={14}/> Back to customers
        </button>
        <h2 style={{ margin: 0, fontSize: 19 }}>{c.name}</h2>
        <p className="modal-sub" style={{ marginTop: 4, marginBottom: 0 }}>{`ID: ${c.id} · Customer profile, KYC vault & account dashboard`}</p>
      </div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
          <button className={`tab ${tab==="dashboard"?"active":""}`} onClick={()=>setTab("dashboard")}>Dashboard</button>
          <button className={`tab ${tab==="profile"?"active":""}`} onClick={()=>setTab("profile")}>Profile & KYC</button>
          <button className={`tab ${tab==="onboarding"?"active":""}`} onClick={()=>setTab("onboarding")}>Onboarding Form</button>
        </div>
        <div style={{ display:"flex", gap:8 }}>
          {canEditCustomer && <button className="btn btn-sm" onClick={()=>setEditingProfile(true)}><Pencil size={13}/> Edit profile</button>}
          <button className="btn btn-sm" onClick={()=>setCreatingDeal(true)}><Handshake size={13}/> Create deal</button>
          <button className="btn btn-sm" onClick={()=>setEmailingCustomer(true)}><Mail size={13}/> Email customer</button>
          <button className="btn btn-sm" onClick={()=>setMarkingOfficeSpace(true)}><Building2 size={13}/> Office Space</button>
          {isAdmin && <button className="btn btn-sm" onClick={()=>setMerging(true)}><Users size={13}/> Merge</button>}
        </div>
      </div>
      <div style={{ borderBottom:"1px solid var(--hair)", marginBottom:18 }} />

      {editingProfile && <NewCustomerModal customer={c} dispatch={dispatch} onClose={()=>setEditingProfile(false)} />}
      {merging && <MergeCustomersModal customer={c} state={state} dispatch={dispatch} onClose={()=>setMerging(false)} onMerged={onClose} />}
      {markingOfficeSpace && <OfficeSpaceModal customer={c} dispatch={dispatch} onClose={()=>setMarkingOfficeSpace(false)} />}

      {creatingDeal && <NewDealModal state={state} dispatch={dispatch} userId={userId} initialCustomer={c.name} onClose={()=>setCreatingDeal(false)} onCreated={(deal)=>setQuoteFor(deal)} />}
      {quoteFor && <QuoteBuilderModal dealId={quoteFor.id} customerName={quoteFor.customer} defaultService={quoteFor.service} services={state.services} itemCatalog={state.itemCatalog} dispatch={dispatch} templates={state.quotationTemplates} subscriptionPlans={state.subscriptionPlans} subscriptions={state.subscriptions} role={role} employees={state.employees} defaultOwner={quoteFor.owner} onClose={()=>setQuoteFor(null)}
        onCreated={(id)=>{ onViewQuotation?.(id, true); setPage?.("quotations"); }} />}

      {emailingCustomer && (() => {
        const tpl = emailTemplateFor(state, "customer_email", { contactName: c.contact || c.name },
          { subject: "", body: `Dear ${c.contact || c.name},\n\n\n\nKind regards,\nAddress Gateway Business Services` });
        return (
          <EmailCustomerModal
            customerName={c.name} customerEmail={c.email} employees={state.employees}
            defaultSubject={tpl.subject} defaultBody={tpl.body}
            dispatch={dispatch} onClose={()=>setEmailingCustomer(false)}
            onSend={({ccNames})=>dispatch({type:"MARK_EMAILED", entity:"customer", id:c.id, customer:c.name, cc:ccNames})}
          />
        );
      })()}

      {tab === "dashboard" && <CustomerDashboard customer={c} state={state} dispatch={dispatch} role={role} userId={userId} />}

      {tab === "onboarding" && <OnboardingFormTab api={api} customerId={c.id} />}

      {tab === "profile" && (
      <>
      {/* Active is only selectable once CR, CP, and EC each have a non-expired expiry — mirrors
          the server-side check in PATCH /customers/:id (see COMPULSORY_KYC_TYPES). Also the same
          check that silently auto-promotes Pending -> Active the moment a doc save completes the
          set — see missingOrExpiredCompulsoryDocs, customers.routes.js. */}
      {(() => {
        const canBeActive = COMPULSORY_KYC_TYPES.every(t => c.docs.some(d => d.type === t && d.expiry && docState(d.expiry).label !== "Expired"));
        const canEditThese = canEditCustomer;
        return (
          <div className="agw-card" style={{ marginBottom: 16, display:"flex", flexWrap:"wrap", gap:16 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10, flex:1, minWidth:260 }}>
              <div>
                <strong style={{ fontSize:13.5 }}>Company status</strong>
                {!canBeActive && <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:2 }}>CR, CP, and EC all need a non-expired expiry date before this can be set Active — it'll switch automatically once they do.</div>}
              </div>
              <select value={c.status} disabled={!canEditThese}
                onChange={e=>dispatch({type:"UPDATE_CUSTOMER", id:c.id, payload:{status:e.target.value}})} style={{ maxWidth:220 }}>
                {CUSTOMER_STATUSES.map(s=><option key={s} value={s} disabled={s==="Active" && !canBeActive && c.status!=="Active"}>{s}</option>)}
              </select>
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10, flex:1, minWidth:260, borderLeft:"1px solid var(--hair)", paddingLeft:16 }}>
              <div>
                <strong style={{ fontSize:13.5 }}>Category</strong>
                <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:2 }}>
                  {c.categoryOverride ? `Manually set to "${c.categoryOverride}".` : "Auto — based on whether a Sales Order, Invoice, or Job Card exists yet."}
                </div>
              </div>
              <select value={c.categoryOverride || ""} disabled={!canEditThese}
                onChange={e=>dispatch({type:"UPDATE_CUSTOMER", id:c.id, payload:{categoryOverride:e.target.value}})} style={{ maxWidth:260 }}>
                <option value="">{`Auto (currently: ${c.category})`}</option>
                {CUSTOMER_CATEGORIES.map(cat=><option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10, flex:1, minWidth:260, borderLeft:"1px solid var(--hair)", paddingLeft:16 }}>
              <div>
                <strong style={{ fontSize:13.5 }}>Sales person</strong>
                <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:2 }}>
                  {c.salesPersonOverride ? "Manually assigned." : "Auto — from this customer's most recent lead/deal owner."}
                </div>
              </div>
              <select value={c.salesPersonOverride || ""} disabled={!canEditThese}
                onChange={e=>dispatch({type:"UPDATE_CUSTOMER", id:c.id, payload:{salesPersonOverride:e.target.value}})} style={{ maxWidth:220 }}>
                <option value="">{`Auto (currently: ${c.salesPerson || "—"})`}</option>
                {state.employees.filter(e=>e.active !== false).map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
          </div>
        );
      })()}
      {c.type === "Company" && (() => {
        const canEditThese = canEditCustomer;
        const year = auditYearFor();
        const required = auditRequired(c, year);
        // UPDATE_CUSTOMER/SET_CUSTOMER_AUDIT_STATUS were previously fire-and-forget here — a
        // failed save (e.g. a pending DB migration) just silently reverted the field with no
        // explanation. Surfacing the error is what would have made that immediately obvious.
        const trySave = async (action) => {
          setAuditSaveError("");
          try { await dispatch(action); }
          catch (err) { setAuditSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again."); }
        };
        return (
          <div className="agw-card" style={{ marginBottom: 16 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10 }}>
              <div>
                <strong style={{ fontSize:13.5 }}>Auditing — {year}</strong>
                <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:2 }}>
                  {!c.crOpenedAt
                    ? "CR opened date not on file — set it to determine whether an audit is required."
                    : required
                      ? `CR opened ${fmtDate(c.crOpenedAt)} — audit required for ${year}. Submission window: ${auditWindowLabel(year)}.`
                      : `CR opened ${fmtDate(c.crOpenedAt)} — opened after the ${year} cutoff (1 Jul), no audit required yet.`}
                </div>
              </div>
              <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
                <input type="date" disabled={!canEditThese} value={c.crOpenedAt || ""} style={{ maxWidth:160 }}
                  onChange={e=>trySave({type:"UPDATE_CUSTOMER", id:c.id, payload:{crOpenedAt:e.target.value}})} />
                {required && (
                  <select value={auditStatusFor(c, year)} disabled={!canEditThese} style={{ maxWidth:160 }}
                    onChange={e=>trySave({type:"SET_CUSTOMER_AUDIT_STATUS", id:c.id, year, payload:{status:e.target.value}})}>
                    <option>Pending</option><option>Submitted</option><option>Not Required</option>
                  </select>
                )}
              </div>
            </div>
            {auditSaveError && <div className="side-note" style={{ color:"var(--danger)", marginTop:10, marginBottom:0 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{auditSaveError}</div>}
          </div>
        );
      })()}
      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(3,1fr)", marginBottom: 16 }}>
        <div className="agw-card"><div className="kpi-label">Created</div><div style={{ fontSize:14, fontWeight:500, marginTop:4 }}>{fmtDate(c.createdAt)}</div></div>
        <div className="agw-card"><div className="kpi-label">Contact person</div><div style={{ fontSize:14, fontWeight:500, marginTop:4 }}>{c.contact || "—"}</div></div>
        <div className="agw-card"><div className="kpi-label">Phone</div><div style={{ fontSize:14, fontWeight:500, marginTop:4, display:"flex", alignItems:"center", gap:4 }}>{c.phone || "—"}<CopyButton value={c.phone} /></div></div>
        <div className="agw-card"><div className="kpi-label">Contact mobile</div><div style={{ fontSize:14, fontWeight:500, marginTop:4, display:"flex", alignItems:"center", gap:4 }}>{c.contactMobile || "—"}<CopyButton value={c.contactMobile} /></div></div>
        <div className="agw-card"><div className="kpi-label">Landline</div><div style={{ fontSize:14, fontWeight:500, marginTop:4, display:"flex", alignItems:"center", gap:4 }}>{c.landline || "—"}<CopyButton value={c.landline} /></div></div>
        <div className="agw-card"><div className="kpi-label">Email</div><div style={{ fontSize:14, fontWeight:500, marginTop:4, display:"flex", alignItems:"center", gap:4, wordBreak:"break-all" }}>{c.email || "—"}<CopyButton value={c.email} /></div></div>
      </div>

      {/* One shared cloud folder for the whole KYC set, not a separate link per document —
          see CloudLinkButton's `big` variant and PATCH /customers/:id/cloud-link. */}
      <div className="agw-card" style={{ marginBottom: 16, display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10 }}>
        <div>
          <strong style={{ fontSize:13.5 }}>KYC cloud folder</strong>
          <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:2 }}>One shared Drive/OneDrive/SharePoint link for all of this customer's documents.</div>
        </div>
        <CloudLinkButton big url={c.cloudLink} onSave={(url)=>dispatch({type:"SET_CUSTOMER_CLOUD_LINK", id:c.id, url})} />
      </div>

      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {/* CR, CP, EC always listed first in that fixed order, then anything else (e.g. "Other"
            documents) in whatever order they were added — the raw docs array's order isn't
            guaranteed to match, since it just reflects however the rows happened to be stored. */}
        {[...c.docs].sort((a,b) => {
          const ia = COMPULSORY_KYC_TYPES.indexOf(a.type), ib = COMPULSORY_KYC_TYPES.indexOf(b.type);
          if (ia===-1 && ib===-1) return 0;
          if (ia===-1) return 1;
          if (ib===-1) return -1;
          return ia-ib;
        }).map(d => {
          // A compulsory type with no expiry yet is a still-empty placeholder, not literally
          // "Expired" — docState(null) would otherwise read that way (day-math against epoch).
          const st = d.expiry ? docState(d.expiry) : { label: "Missing", cls: "stamp-warning" };
          if (inlineEditDocId === d.id) {
            return (
              <div key={d.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
                <span style={{ flex:"1 1 120px", minWidth:0, fontSize:13.5, fontWeight:500 }}>{d.type}</span>
                <input value={inlineEditValues.number} style={{ fontSize:13, padding:"5px 7px", flex:"1 1 140px" }}
                  onChange={e=>setInlineEditValues(v=>({...v, number:e.target.value}))} />
                <input type="date" value={inlineEditValues.expiry} style={{ fontSize:13, padding:"5px 7px" }}
                  onChange={e=>setInlineEditValues(v=>({...v, expiry:e.target.value}))} />
                <Stamp tone={st.cls.replace("stamp-","")}>{st.label}</Stamp>
                <span style={{ display:"flex", gap:2, marginLeft:"auto" }}>
                  <button className="btn btn-sm btn-ghost" title="Save" disabled={!canSaveInlineEditDoc(d)} onClick={()=>saveInlineEditDoc(d)}><Check size={14}/></button>
                  <button className="btn btn-sm btn-ghost" title="Cancel" onClick={cancelInlineEditDoc}><X size={14}/></button>
                </span>
              </div>
            );
          }
          return (
            <div key={d.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
              <span style={{ flex:"1 1 120px", minWidth:0, fontSize:13.5, fontWeight:500 }}>{d.type}</span>
              <span className="mono" style={{display:"flex",alignItems:"center",gap:4,fontSize:13}}>{d.number}<CopyButton value={d.number} /></span>
              <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>{d.expiry ? fmtDate(d.expiry) : "—"}</span>
              <Stamp tone={st.cls.replace("stamp-","")}>{st.label}</Stamp>
              <span style={{ marginLeft:"auto" }}><RowActions onEdit={()=>startInlineEditDoc(d)} onRemove={()=>setRemoveDoc(d)} /></span>
            </div>
          );
        })}
      </div>

      <div className="agw-card" style={{ marginTop: 16 }}>
        <strong style={{ fontSize: 13 }}>Add KYC document</strong>
        <div className="row3" style={{ marginTop: 10 }}>
          <div className="field"><label>Type</label>
            <select value={docTypeChoice} onChange={e=>setDoc({...doc, type: e.target.value==="Other" ? "" : e.target.value})}>
              {COMPULSORY_KYC_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
              <option value={OFFICE_SPACE_DOC_TYPE}>{OFFICE_SPACE_DOC_TYPE}</option>
              <option value="Other">Other</option>
            </select>
          </div>
          {docTypeChoice === "Other"
            ? <div className="field"><label>Document name</label><input value={doc.type} onChange={e=>setDoc({...doc,type:e.target.value})} placeholder="e.g. Passport" /></div>
            : <div className="field"><label>Number</label><input value={doc.number} onChange={e=>setDoc({...doc,number:e.target.value})} /></div>}
          <div className="field">
            <label>{docTypeChoice === OFFICE_SPACE_DOC_TYPE ? "Renewal date" : "Expiry date"}{isCompulsoryDocType ? " (required)" : ""}</label>
            <input type="date" value={doc.expiry} onChange={e=>setDoc({...doc,expiry:e.target.value})} />
          </div>
        </div>
        {docTypeChoice === "Other" && (
          <div className="field"><label>Number</label><input value={doc.number} onChange={e=>setDoc({...doc,number:e.target.value})} /></div>
        )}
        {isCompulsoryDocType && !doc.expiry && (
          <div className="side-note" style={{ marginTop:0 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{doc.type} needs an expiry date before it can be saved.</div>
        )}
        {docTypeChoice === OFFICE_SPACE_DOC_TYPE && !doc.expiry && (
          <div className="side-note" style={{ marginTop:0 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>Set the renewal date to get a reminder starting one month before it's due.</div>
        )}
        <div style={{ display:"flex", gap:8 }}>
          <button className="btn btn-primary btn-sm" disabled={!canSaveDoc} onClick={saveDoc}>Add document</button>
        </div>
      </div>

      <div style={{ marginTop: 22, borderTop: "1px solid var(--hair)", paddingTop: 16 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <strong style={{ fontSize: 13 }}><Building2 size={14} style={{ verticalAlign:-2, marginRight:5 }}/>Company employees</strong>
          <button className="btn btn-sm" onClick={()=>showAddEmp ? cancelEditEmp() : setShowAddEmp(true)}>{showAddEmp ? "Cancel" : "Add employee"}</button>
        </div>
        <p className="modal-sub" style={{ marginTop: 4, marginBottom: 10 }}>Staff working under this client's company — track their QID, passport and visa expiry the same way as the company's own KYC.</p>

        {showAddEmp && (
          <div className="agw-card" style={{ marginBottom: 12 }}>
            <strong style={{ fontSize:12.5 }}>{empEditingId ? "Edit employee" : "New employee"}</strong>
            <div className="row2" style={{ marginTop:6 }}>
              <div className="field"><label>Name</label><input value={empForm.name} onChange={e=>setEmpForm({...empForm,name:e.target.value})} placeholder="Full name" /></div>
              <div className="field"><label>Designation</label><input value={empForm.designation} onChange={e=>setEmpForm({...empForm,designation:e.target.value})} placeholder="Job title" /></div>
            </div>
            <button className="btn btn-primary btn-sm" disabled={!empForm.name} onClick={saveEmp}>
              {empEditingId ? "Save changes" : "Save employee"}
            </button>
          </div>
        )}

        {c.employees.length === 0 && !showAddEmp && <div className="side-note">No employees on file yet — add one to start tracking their document expiry.</div>}

        {c.employees.map(emp => (
          <div className="agw-card" key={emp.id} style={{ marginBottom: 10 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{emp.name}</div>
                <div style={{ fontSize: 11.5, color:"var(--ink-soft)" }}>{emp.designation || "—"}</div>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                <button className="btn btn-sm btn-ghost" onClick={()=>toggleAddEmpDoc(emp.id)}>{docForEmp===emp.id && !empDocEditingId ? "Cancel" : "Add document"}</button>
                <RowActions onEdit={()=>startEditEmp(emp)} onRemove={()=>setRemoveEmp(emp)} />
              </div>
            </div>
            <div style={{ display:"flex", gap:6, marginTop: 8, flexWrap:"wrap", alignItems:"center" }}>
              {emp.docs.length === 0 && <span className="pill">No documents</span>}
              {emp.docs.map(d => {
                const st = docState(d.expiry);
                return (
                  <span key={d.id} style={{ display:"inline-flex", alignItems:"center", gap:4 }}>
                    <span className="pill" style={{ background: "var(--page)" }}>{d.type}: <span style={{color: st.label==="Valid"?"var(--success)":st.label==="Expired"?"var(--danger)":"var(--warning)"}}>{st.label}</span></span>
                    <CloudLinkButton url={d.cloudLink} onSave={(url)=>dispatch({type:"SET_EMPLOYEE_DOC_CLOUD_LINK", customerId:c.id, employeeId:emp.id, docId:d.id, url})} />
                    <RowActions onEdit={()=>startEditEmpDoc(emp.id, d)} onRemove={()=>setRemoveEmpDoc({ empId:emp.id, doc:d })} />
                  </span>
                );
              })}
            </div>
            {docForEmp === emp.id && (
              <>
                <strong style={{ fontSize:12, display:"block", marginTop:10 }}>{empDocEditingId ? "Edit document" : "New document"}</strong>
                <div className="row3" style={{ marginTop: 6 }}>
                  <div className="field"><label>Type</label><input value={empDoc.type} onChange={e=>setEmpDoc({...empDoc,type:e.target.value})} /></div>
                  <div className="field"><label>Number</label><input value={empDoc.number} onChange={e=>setEmpDoc({...empDoc,number:e.target.value})} /></div>
                  <div className="field"><label>Expiry</label><input type="date" value={empDoc.expiry} onChange={e=>setEmpDoc({...empDoc,expiry:e.target.value})} /></div>
                </div>
                <div className="field"><label>Cloud storage link (optional)</label><input value={empDoc.cloudLink} onChange={e=>setEmpDoc({...empDoc,cloudLink:e.target.value})} placeholder="Google Drive / OneDrive / SharePoint link" /></div>
                <div style={{ display:"flex", gap:8 }}>
                  <button className="btn btn-primary btn-sm" onClick={()=>saveEmpDoc(emp.id)}>{empDocEditingId ? "Save changes" : "Save document"}</button>
                  {empDocEditingId && <button className="btn btn-sm" onClick={cancelEditEmpDoc}>Cancel</button>}
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {removeDoc && <ConfirmModal title={`Remove ${removeDoc.type}?`} body="This document will be removed from the KYC vault." onConfirm={()=>dispatch({type:"DELETE_KYC_DOC", customerId:c.id, docId:removeDoc.id})} onClose={()=>setRemoveDoc(null)} />}
      {removeEmp && <ConfirmModal title={`Remove ${removeEmp.name}?`} body="This removes the employee and all of their documents from this customer." onConfirm={()=>dispatch({type:"DELETE_CUSTOMER_EMPLOYEE", customerId:c.id, employeeId:removeEmp.id})} onClose={()=>setRemoveEmp(null)} />}
      {removeEmpDoc && <ConfirmModal title={`Remove ${removeEmpDoc.doc.type}?`} body="This document will be removed from the employee's record." onConfirm={()=>dispatch({type:"DELETE_CUSTOMER_EMPLOYEE_DOC", customerId:c.id, employeeId:removeEmpDoc.empId, docId:removeEmpDoc.doc.id})} onClose={()=>setRemoveEmpDoc(null)} />}
      </>
      )}
    </div>
  );
}

// Opened from CustomerDetailModal — merges another (duplicate) customer's leads/deals/
// quotations/sales orders/invoices/job cards/subscriptions/KYC docs/staff/onboarding forms onto
// `customer`, filling any of `customer`'s own blank profile fields from the other one, then
// deletes it. `customer` (the one this was opened from) defaults to the side that's kept —
// swappable, since which record is "the good one" isn't always the one you happened to open.
function MergeCustomersModal({ customer, state, dispatch, onClose, onMerged, initialOtherId }) {
  const others = state.customers.filter(o => o.id !== customer.id);
  // Own text state for what's being typed — deriving the input's value from the resolved match
  // (via otherId) meant every keystroke before a full exact name match snapped it back to empty,
  // making it impossible to type anything at all.
  // initialOtherId (from the "Check duplicates" list) prefills this with the flagged customer's
  // name instead of making the admin retype it.
  const [otherQuery, setOtherQuery] = useState(() => others.find(o => o.id === initialOtherId)?.name || "");
  const [keepId, setKeepId] = useState(customer.id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const other = others.find(o => o.name === otherQuery);
  const kept = keepId === customer.id ? customer : other;
  const merged = keepId === customer.id ? other : customer;

  const handleMerge = async () => {
    setSaving(true);
    setError("");
    try {
      await dispatch({ type: "MERGE_CUSTOMERS", targetId: kept.id, sourceId: merged.id });
      onClose();
      onMerged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't merge — please try again.");
      setSaving(false);
    }
  };

  return (
    <Modal title="Merge duplicate customer" sub={`Combine another customer's records into ${customer.name}, or the other way around.`} onClose={onClose} width={520}>
      <div className="field">
        <label>Duplicate customer</label>
        <input list="merge-customer-options" value={otherQuery} placeholder="Type or pick the duplicate customer"
          onChange={e => setOtherQuery(e.target.value)} />
        <datalist id="merge-customer-options">{others.map(o => <option key={o.id} value={o.name} />)}</datalist>
      </div>

      {other && (
        <>
          <div className="field">
            <label>Keep</label>
            <select value={keepId} onChange={e => setKeepId(e.target.value)}>
              <option value={customer.id}>{customer.name}</option>
              <option value={other.id}>{other.name}</option>
            </select>
          </div>
          <div className="side-note" style={{ marginTop: 0 }}>
            <strong>{kept.name}</strong> is kept. All of <strong>{merged.name}</strong>'s leads, deals, quotations, sales orders,
            invoices, job cards, subscriptions, KYC documents, and staff records move onto {kept.name}, then {merged.name} is deleted —
            this can't be undone. Any of {kept.name}'s own profile fields that are already filled in stay as they are; only blank ones
            get filled from {merged.name}.
          </div>
          {error && <div className="side-note" style={{ marginTop: 10, color: "var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{error}</div>}
        </>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" style={{background:"var(--danger)", borderColor:"var(--danger)"}} disabled={!other || saving} onClick={handleMerge}>
          {saving ? "Merging…" : `Merge & delete ${merged?.name || ""}`}
        </button>
      </div>
    </Modal>
  );
}

// Computed once when the modal opens (not on every CustomersPage render — the O(n²) name-similarity
// scan is cheap for a few hundred customers but pointless to redo on every keystroke elsewhere).
function DuplicateCustomersModal({ state, dispatch, onClose }) {
  const groups = useMemo(() => findDuplicateCustomerGroups(state.customers), [state.customers]);
  const [mergePair, setMergePair] = useState(null); // { customer, otherId }

  return (
    <Modal title="Possible duplicate customers" width={720}
      sub={`${groups.length} group${groups.length!==1?"s":""} found by similar name, phone, or email — review and merge as needed.`}
      onClose={onClose}>
      {groups.length === 0 ? (
        <Empty icon={Copy} text="No likely duplicates found." />
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:12, maxHeight:"62vh", overflowY:"auto" }}>
          {groups.map((g, gi) => (
            <div key={gi} className="agw-card" style={{ padding:12 }}>
              <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginBottom:8 }}>{g.reasons.join(" · ")}</div>
              {g.members.map(m => (
                <div key={m.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:10, padding:"7px 0", borderTop:"1px solid var(--hair)" }}>
                  <div style={{ minWidth:0 }}>
                    <div style={{ fontWeight:500, fontSize:13.5 }}>{m.name}</div>
                    <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{[m.phone, m.email, m.category].filter(Boolean).join(" · ") || "—"}</div>
                  </div>
                  <button className="btn btn-sm" style={{ flexShrink:0 }}
                    onClick={()=>setMergePair({ customer: m, otherId: g.members.find(x=>x.id!==m.id)?.id })}>
                    Review & merge
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {mergePair && (
        <MergeCustomersModal
          customer={mergePair.customer} initialOtherId={mergePair.otherId}
          state={state} dispatch={dispatch}
          onClose={()=>setMergePair(null)} onMerged={()=>setMergePair(null)}
        />
      )}
    </Modal>
  );
}

function CustomerDashboard({ customer: c, state, dispatch, role, userId }) {
  // Prefer the reliable customerId link; only fall back to name-matching for legacy rows that
  // predate that link (customerId null) — same rule as the backend's /customers/:id/dashboard.
  const belongsToCustomer = (x) => x.customerId ? x.customerId === c.id : x.customer === c.name;
  const quotations = state.quotations.filter(belongsToCustomer);
  const invoices = state.invoices.filter(belongsToCustomer);
  const jobCards = state.jobCards.filter(belongsToCustomer);
  const [openQuoteId, setOpenQuoteId] = useState(null);
  const openQuote = openQuoteId ? state.quotations.find(q => q.id === openQuoteId) : null;
  const [pdfInvoice, setPdfInvoice] = useState(null);
  const [openJobId, setOpenJobId] = useState(null);
  const openJob = openJobId ? state.jobCards.find(j => j.id === openJobId) : null;
  const [downloadingStatement, setDownloadingStatement] = useState(false);
  const [pay, setPay] = useState(null);
  const [refundFor, setRefundFor] = useState(null);
  const [editInvoice, setEditInvoice] = useState(null);
  const [removeInvoice, setRemoveInvoice] = useState(null);
  const [history, setHistory] = useState(null);
  const canRecordPayment = isAccountsOrAdmin(role);
  const isAdmin = ADMIN_LIKE.includes(role);
  const customerOptions = state.customers.map(cu => cu.name);

  const quoteTotal = (q) => quoteTotals(q.items, q.orderDiscount, q.orderDiscountType || "amount").total;
  const totalInvoiced = invoices.reduce((a,inv) => a + inv.amount, 0);
  const totalPaid = invoices.reduce((a,inv) => a + inv.payments.reduce((x,p)=>x+p.amount,0), 0);
  const totalBalance = invoices.reduce((a,inv) => a + invoiceBalance(inv), 0);

  const jobStatusCounts = jobCards.reduce((acc,j) => { acc[j.status] = (acc[j.status]||0)+1; return acc; }, {});

  return (
    <div>
      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(4,1fr)", marginBottom: 18 }}>
        <div className="agw-card"><div className="kpi-label">Quotations</div><div className="kpi-value disp">{quotations.length}</div></div>
        <div className="agw-card"><div className="kpi-label">Invoices</div><div className="kpi-value disp">{invoices.length}</div></div>
        <div className="agw-card"><div className="kpi-label">Job cards</div><div className="kpi-value disp">{jobCards.length}</div></div>
        <div className="agw-card"><div className="kpi-label">Outstanding balance</div><div className="kpi-value disp" style={{ color: totalBalance>0 ? "var(--danger)" : "var(--success)" }}>{money(totalBalance)}</div></div>
      </div>

      <div style={{ marginBottom: 8 }}><strong style={{ fontSize:13 }}>Quotations</strong> <span className="pill">{quotations.length} total</span></div>
      <div style={{ marginBottom:18 }}>
        {quotations.length === 0 ? <div className="agw-card"><Empty icon={FileText} text="No quotations for this customer yet." /></div> : (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {quotations.map(q => (
            <div key={q.id} className="agw-card row-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap", cursor:"pointer" }}
              onClick={()=>setOpenQuoteId(q.id)}>
              <span className="mono" style={{flex:"1 1 100px", minWidth:0}}>{q.id}</span>
              <span style={{flex:"1 1 160px", minWidth:0, fontSize:12.5, color:"var(--ink-soft)"}}>{q.items[0]?.service || "—"}</span>
              <span className="mono" style={{fontSize:13}}>{money(quoteTotal(q))}</span>
              <Stamp tone={statusTone(q.status)}>{q.status}</Stamp>
              <span style={{ marginLeft:"auto" }}><button className="btn btn-sm btn-ghost" onClick={(e)=>{ e.stopPropagation(); setOpenQuoteId(q.id); }}><FileText size={13}/> View</button></span>
            </div>
          ))}
        </div>)}
      </div>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 8 }}>
        <div><strong style={{ fontSize:13 }}>Invoices & Statement</strong> <span className="pill">{invoices.length} total</span></div>
        <button className="btn btn-sm" disabled={downloadingStatement} onClick={async ()=>{
          setDownloadingStatement(true);
          try {
            const blob = await api.customers.downloadStatementPdf(c.id);
            downloadBlob(`Statement-${c.id}.pdf`, blob);
          } catch (err) {
            alert(err instanceof ApiError ? err.message : "Couldn't generate the statement — please try again.");
          } finally {
            setDownloadingStatement(false);
          }
        }}><FileText size={13}/> {downloadingStatement ? "Generating…" : "Download Statement"}</button>
      </div>
      <div className="agw-card" style={{ padding:0, marginBottom:8 }}>
        {invoices.length === 0 ? <Empty icon={Receipt} text="No invoices for this customer yet." /> : (
        <table className="agw-table">
          <thead><tr><th>Invoice</th><th>Service</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {invoices.map(inv => {
              const paid = inv.payments.reduce((a,p)=>a+p.amount,0);
              const balance = invoiceBalance(inv);
              const invService = state.salesOrders.find(so=>so.id===inv.salesOrderId)?.service || state.subscriptions.find(s=>s.id===inv.subscriptionId)?.plan || "—";
              return (
                <tr key={inv.id}>
                  <td className="mono">{inv.id}</td>
                  <td style={{maxWidth:160}}>{invService}</td>
                  <td className="mono">{money(inv.amount)}</td>
                  <td className="mono">{money(paid)}</td>
                  <td className="mono" style={{ color: balance>0 ? "var(--danger)" : "var(--success)" }}>
                    {money(balance)}
                    {inv.nextPaymentDate && <div style={{fontSize:10, color:"var(--ink-soft)", fontWeight:400}}>Next {fmtDate(inv.nextPaymentDate)}</div>}
                  </td>
                  <td><Stamp tone={statusTone(inv.status)}>{inv.status}</Stamp></td>
                  <td style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                    {balance > 0 && canRecordPayment && <button className="btn btn-sm" onClick={()=>setPay(inv)}>Record payment</button>}
                    {paid > 0 && canRecordPayment && <button className="btn btn-sm btn-ghost" style={{color:"var(--danger)"}} onClick={()=>setRefundFor(inv)}>Issue refund</button>}
                    {inv.payments.length > 0 && <button className="btn btn-sm btn-ghost" onClick={()=>setHistory(inv)}>Payments</button>}
                    <button className="btn btn-sm btn-ghost" onClick={()=>setPdfInvoice(inv)}><FileText size={13}/> View</button>
                    <RowActions onEdit={canRecordPayment ? ()=>setEditInvoice(inv) : null} onRemove={isAdmin ? ()=>setRemoveInvoice(inv) : null} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>)}
      </div>
      {invoices.length > 0 && (
        <div className="agw-card" style={{ marginBottom:18 }}>
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, marginBottom:4 }}><span style={{color:"var(--ink-soft)"}}>Total invoiced (Statement)</span><span className="mono">{money(totalInvoiced)}</span></div>
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, marginBottom:4 }}><span style={{color:"var(--ink-soft)"}}>Total paid</span><span className="mono">{money(totalPaid)}</span></div>
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:14, fontWeight:600, borderTop:"1px solid var(--hair)", paddingTop:6 }}><span>Balance due</span><span className="mono" style={{ color: totalBalance>0 ? "var(--danger)" : "var(--success)" }}>{money(totalBalance)}</span></div>
        </div>
      )}

      <div style={{ marginBottom: 8 }}>
        <strong style={{ fontSize:13 }}>Job Cards</strong> <span className="pill">{jobCards.length} total</span>
        {Object.entries(jobStatusCounts).map(([st,ct]) => <span key={st} className="pill" style={{marginLeft:4}}>{st}: {ct}</span>)}
      </div>
      <div>
        {jobCards.length === 0 ? <div className="agw-card"><Empty icon={ClipboardList} text="No job cards for this customer yet." /></div> : (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {jobCards.map(j => (
            <div key={j.id} className="agw-card row-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap", cursor:"pointer" }}
              onClick={()=>setOpenJobId(j.id)}>
              <span className="mono" style={{flex:"1 1 100px", minWidth:0}}>{j.id}</span>
              <span style={{flex:"1 1 180px", minWidth:0, fontSize:12.5, color:"var(--ink-soft)"}}>{j.service}</span>
              <span style={{fontSize:12.5}}>{j.priority}</span>
              <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>{fmtDate(j.targetDate)}</span>
              <Stamp tone={statusTone(j.status)}>{j.status}</Stamp>
              <span style={{ marginLeft:"auto" }}><button className="btn btn-sm btn-ghost" onClick={(e)=>{ e.stopPropagation(); setOpenJobId(j.id); }}><FileText size={13}/> View</button></span>
            </div>
          ))}
        </div>)}
      </div>

      {openQuote && <QuoteDetailModal quotation={openQuote} state={state} dispatch={dispatch} role={role} userId={userId} customerOptions={customerOptions} templates={state.quotationTemplates} onClose={()=>setOpenQuoteId(null)} />}
      {pdfInvoice && (() => {
        const linkedSo = pdfInvoice.salesOrderId ? state.salesOrders.find(s=>s.id===pdfInvoice.salesOrderId) : null;
        const linkedQuotation = linkedSo?.quotationId ? state.quotations.find(q=>q.id===linkedSo.quotationId) : null;
        return <InvoicePdfModal invoice={pdfInvoice} items={linkedQuotation?.items || []} role={role} onClose={()=>setPdfInvoice(null)} />;
      })()}
      {openJob && <JobDetailModal job={openJob} state={state} dispatch={dispatch} role={role} userId={userId} employees={state.employees} approvalTypes={state.approvalTypes}
        onClose={()=>setOpenJobId(null)} onReassign={()=>setOpenJobId(null)} />}
      {pay && <RecordInvoicePaymentModal invoice={pay} dispatch={dispatch} onClose={()=>setPay(null)} />}
      {refundFor && <RecordInvoicePaymentModal invoice={refundFor} dispatch={dispatch} onClose={()=>setRefundFor(null)} isRefund />}
      {editInvoice && <EditInvoiceModal invoice={editInvoice} dispatch={dispatch} onClose={()=>setEditInvoice(null)} />}
      {removeInvoice && <ConfirmModal title={`Remove invoice ${removeInvoice.id}?`} body={`${removeInvoice.customer} — ${money(removeInvoice.amount)}. Any recorded payments are removed with it. This can't be undone.`}
        onConfirm={()=>{ dispatch({type:"DELETE_INVOICE", id:removeInvoice.id}); setRemoveInvoice(null); }} onClose={()=>setRemoveInvoice(null)} />}
      {history && <PaymentHistoryModal invoice={history} dispatch={dispatch} onClose={()=>setHistory(null)} />}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* SUBSCRIPTIONS                                                           */
/* ---------------------------------------------------------------------- */

const daysBetween = (a, b) => Math.ceil((new Date(b) - new Date(a)) / 86400000);

function subStatusOf(sub) {
  if (sub.status === "Cancelled") return "Cancelled";
  if (daysBetween(daysFromNow(0), sub.expiryDate) < 0) return "Expired";
  if (daysBetween(daysFromNow(0), sub.expiryDate) <= 30) return "Expiring Soon";
  return "Active";
}
const subStatusTone = (s) => s === "Active" ? "success" : s === "Expiring Soon" ? "warning" : s === "Expired" ? "danger" : "neutral";

// A "transaction" is one Job Card for this customer. Counted automatically from Job Cards
// created since this subscription cycle started (renewal resets the count since startDate moves).
// Cancelled job cards don't consume the allowance.
function subTransactionsUsed(sub, state) {
  return state.jobCards.filter(j => {
    if (!sameSubCustomer(j, sub)) return false;
    if (j.status === "Cancelled" || j.status === "Pending Approval") return false;
    // Excludes the plan's own service (e.g. Growth Partner Program) — that job card is what
    // creates or renews the subscription itself, not a client transaction spent under it.
    if (j.service === sub.plan) return false;
    // A job billed through its own quotation -> sales order -> invoice is a separately paid,
    // out-of-scope deal ("Extra Job" — see isExtraJobForGrowthPartner), not one of the plan's
    // included transactions, so it doesn't count against the allowance either.
    if (j.salesOrderId) return false;
    const createdAt = j.statusLog?.[0]?.at || sub.startDate;
    return createdAt >= sub.startDate;
  }).length;
}

function SubscriptionsPage({ state, dispatch, role, userId, glassTheme }) {
  const [tab, setTab] = useState("subscriptions");
  const [newSub, setNewSub] = useState(false);
  const [detailFor, setDetailFor] = useState(null);
  const [editSub, setEditSub] = useState(null);
  const [removeSub, setRemoveSub] = useState(null);
  const isAdmin = ADMIN_LIKE.includes(role);

  // Ownership scoping (who sees which subscriptions) is now enforced server-side in
  // GET /subscriptions, same reasoning as everywhere else — state.subscriptions already IS "my
  // visible subscriptions" by the time it reaches here, so no client-side re-filtering.
  const [query, setQuery] = useState("");
  const visibleSubs = state.subscriptions
    .filter(s => [s.customer, s.id, s.plan].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const pg = usePagination(visibleSubs);

  const activeCount = visibleSubs.filter(s => subStatusOf(s) === "Active").length;
  const expiringCount = visibleSubs.filter(s => subStatusOf(s) === "Expiring Soon").length;
  const expiredCount = visibleSubs.filter(s => subStatusOf(s) === "Expired").length;
  const annualValue = visibleSubs.filter(s => s.status !== "Cancelled").reduce((a,s)=>a+s.annualFee,0);

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(4,1fr)", marginBottom: 18 }}>
        <div className="agw-card"><div className="kpi-label">Active subscriptions</div><div className="kpi-value disp">{activeCount}</div></div>
        <div className="agw-card"><div className="kpi-label">Expiring within 30 days</div><div className="kpi-value disp">{expiringCount}</div></div>
        <div className="agw-card"><div className="kpi-label">Expired</div><div className="kpi-value disp">{expiredCount}</div></div>
        <div className="agw-card"><div className="kpi-label">Annualized value</div><div className="kpi-value disp">{money(annualValue)}</div></div>
      </div>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
          <button className={`tab ${tab==="subscriptions"?"active":""}`} onClick={()=>setTab("subscriptions")}>Customer Subscriptions</button>
          <button className={`tab ${tab==="catalog"?"active":""}`} onClick={()=>setTab("catalog")}>Plans & Services</button>
        </div>
        {tab === "subscriptions" && (
          <div style={{ display:"flex", gap:8, alignItems:"center" }}>
            <div style={{ position:"relative", maxWidth: 260 }}>
              <Search size={15} style={{ position:"absolute", left:12, top:9, color:"var(--ink-soft)" }} />
              <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search subscriptions"
                style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"7px 12px 7px 34px", fontSize:13, background:"var(--surface)" }} />
            </div>
            <button className="btn btn-sm" onClick={()=>exportCSV("subscriptions.csv",
              ["Subscription ID","Customer","Plan","Tier","Annual Fee","Start","Expiry","Status"],
              visibleSubs.map(s=>[s.id, s.customer, s.plan, s.tier, s.annualFee, s.startDate, s.expiryDate, subStatusOf(s)]))}>
              <Download size={13}/> Export
            </button>
            {role !== "viewer" && <button className="btn btn-primary" onClick={()=>setNewSub(true)}><Plus size={15}/> New subscription</button>}
          </div>
        )}
      </div>

      {tab === "subscriptions" && (
        <div>
          {visibleSubs.length === 0 ? <div className="agw-card"><Empty icon={Repeat} text="No subscriptions yet — start one from the Growth Partner Program." /></div> : (
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {pg.pageRows.map((sub, i) => {
              const tierDef = state.subscriptionPlans[sub.plan]?.tiers.find(t=>t.name===sub.tier);
              const status = subStatusOf(sub);
              const used = subTransactionsUsed(sub, state);
              const over = tierDef && used > tierDef.transactionsIncluded;
              return (
                <div key={sub.id} className="agw-card row-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap", cursor:"pointer" }}
                  onClick={()=>setDetailFor(sub)}>
                  <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
                  <div style={{ flex:"1 1 180px", minWidth:0 }}>
                    <div style={{ fontSize:13.5, fontWeight:500 }}>{sub.customer}</div>
                    <div className="mono" style={{ fontSize:11, color:"var(--ink-soft)" }}>{sub.id}</div>
                  </div>
                  <div style={{ flex:"1 1 200px", minWidth:0, fontSize:12, color:"var(--ink-soft)" }}>
                    {sub.plan} · <span className="pill">{sub.tier}</span> · Start {fmtDate(sub.startDate)} · Expires {fmtDate(sub.expiryDate)}
                  </div>
                  <span className="mono" style={{fontSize:13}}>{money(sub.annualFee)}</span>
                  <span style={{fontSize:12, color: over ? "var(--danger)" : "var(--ink-soft)", whiteSpace:"nowrap"}}>
                    {tierDef?.transactionsIncluded != null ? `${used}/${tierDef.transactionsIncluded} job cards${over ? " ⚠" : ""}` : "—"}
                  </span>
                  <Stamp tone={subStatusTone(status)}>{status}</Stamp>
                  <span style={{ marginLeft:"auto" }} onClick={e=>e.stopPropagation()}>
                    <RowActions onEdit={isAdmin ? ()=>{ setEditSub(sub); } : null} onRemove={isAdmin ? ()=>setRemoveSub(sub) : null} />
                  </span>
                </div>
              );
            })}
          </div>)}
          <PaginationBar {...pg} />
        </div>
      )}

      {tab === "catalog" && <PlanCatalog state={state} dispatch={dispatch} isAdmin={isAdmin} />}

      {newSub && <NewSubscriptionModal state={state} dispatch={dispatch} onClose={()=>setNewSub(false)} />}
      {detailFor && <SubscriptionDetailModal subscription={detailFor} state={state} dispatch={dispatch} isAdmin={isAdmin} onClose={()=>setDetailFor(null)} />}
      {editSub && <EditSubscriptionModal subscription={editSub} state={state} dispatch={dispatch} onClose={()=>setEditSub(null)} />}
      {removeSub && <ConfirmModal title={`Remove ${removeSub.id}?`} body={`${removeSub.customer} — ${removeSub.plan} (${removeSub.tier}). This can't be undone.`} onConfirm={()=>dispatch({type:"DELETE_SUBSCRIPTION", id:removeSub.id})} onClose={()=>setRemoveSub(null)} />}
    </div>
  );
}

const TIER_FIELD_ROWS = [
  { key:"companySize", label:"Company Size" },
  { key:"transactionsIncluded", label:"Transactions Included", format:(v)=>`${v} only` },
  { key:"hukoomiServices", label:"Hukoomi Services" },
  { key:"trainingSessions", label:"Value Added Services", format:(v,t)=>`Training: ${v} sessions (${money(t.trainingRate||0)}/session) — ${t.trainingTeamMembers||1} team member${(t.trainingTeamMembers||1)>1?"s":""}` },
  { key:"legalAdvising", label:"Legal Advising", format:(v)=> v>0 ? `${v} session` : "—" },
  { key:"dedicatedPro", label:"Dedicated PRO Officer", format:(v)=> v ? "Dedicated PRO" : "—" },
  { key:"translationPages", label:"Translation Service", format:(v)=> v ? `${v} page${v>1?"s":""}` : "—" },
];

function PlanCatalog({ state, dispatch, isAdmin }) {
  const planNames = Object.keys(state.subscriptionPlans);
  const [selected, setSelected] = useState(planNames[0]);
  const [editTier, setEditTier] = useState(null);
  const [form, setForm] = useState(null);
  const [addingService, setAddingService] = useState(false);
  const [removePlan, setRemovePlan] = useState(null);
  const [removeTier, setRemoveTier] = useState(null);
  const [addingTier, setAddingTier] = useState(false);
  const [newTierName, setNewTierName] = useState("");
  const [editingTerms, setEditingTerms] = useState(false);
  const [termsText, setTermsText] = useState("");

  const plan = state.subscriptionPlans[selected];
  if (!plan) return <Empty icon={Repeat} text="No subscription services yet — add one to get started." />;

  const visibleRows = TIER_FIELD_ROWS.filter(row => plan.tiers.some(t => t[row.key] !== undefined && t[row.key] !== "" && t[row.key] !== null));
  const extraLabels = [...new Set(plan.tiers.flatMap(t => (t.extraFeatures||[]).map(f=>f.label)))];

  const startEdit = (t) => { setEditTier(t.name); setForm({...t, extraFeaturesText: (t.extraFeatures||[]).map(f=>`${f.label}: ${f.value}`).join("\n")}); };
  const save = () => {
    const extraFeatures = (form.extraFeaturesText||"").split("\n").map(l=>l.trim()).filter(Boolean).map(line => {
      const idx = line.indexOf(":");
      return idx>=0 ? { label: line.slice(0,idx).trim(), value: line.slice(idx+1).trim() } : { label: line, value: "" };
    });
    const { extraFeaturesText, ...rest } = form;
    dispatch({type:"UPDATE_PLAN_TIER", plan:selected, tierName:editTier, payload:{...rest, extraFeatures}});
    setEditTier(null); setForm(null);
  };

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:8 }}>
        <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
          {planNames.map(name => (
            <button key={name} className="btn btn-sm" style={{
                background: selected===name ? "var(--brand)" : "var(--surface)", color: selected===name ? "#fff" : "var(--ink)",
                borderColor: selected===name ? "var(--brand)" : "var(--hair)" }}
              onClick={()=>setSelected(name)}>{name}</button>
          ))}
        </div>
        {isAdmin && <button className="btn btn-sm btn-primary" onClick={()=>setAddingService(true)}><Plus size={13}/> Add service</button>}
      </div>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom: 4 }}>
        <p className="modal-sub" style={{ marginBottom: 16, maxWidth: 640 }}>{plan.description}</p>
        {isAdmin && <RowActions onRemove={()=>setRemovePlan(selected)} />}
      </div>

      <div style={{ display:"flex", gap:16, overflowX:"auto", paddingTop: 14, paddingBottom: 6 }}>
        {plan.tiers.map((t, i) => {
          const popular = plan.tiers.length >= 3 && i === 1;
          const rows = [
            ...visibleRows.map(row => ({ label: row.label, value: t[row.key]!==undefined ? (row.format ? row.format(t[row.key], t) : t[row.key]) : null })),
            ...extraLabels.map(label => ({ label, value: (t.extraFeatures||[]).find(f=>f.label===label)?.value || null })),
          ].map(r => ({ ...r, value: r.value === "—" ? null : r.value }));
          return (
            <div key={t.name} style={{
              flex: "1 0 220px", minWidth: 220, maxWidth: 280, position:"relative",
              background: "var(--surface)", borderRadius: 16, padding: "22px 20px",
              border: popular ? "2px solid var(--brand)" : "1px solid var(--hair)",
              boxShadow: popular ? "0 8px 24px rgba(19,145,172,0.14)" : "0 1px 3px rgba(0,0,0,0.04)",
            }}>
              {popular && (
                <div style={{ position:"absolute", top:-12, left:"50%", transform:"translateX(-50%)", background:"var(--brand)", color:"#fff",
                  fontSize:10.5, fontWeight:600, letterSpacing:".03em", padding:"4px 12px", borderRadius:20, whiteSpace:"nowrap" }}>MOST POPULAR</div>
              )}
              <div style={{ textAlign:"center", fontSize:12, fontWeight:600, letterSpacing:".04em", color:"var(--ink-soft)", marginTop: popular ? 6 : 0 }}>{t.name.toUpperCase()}</div>
              <div style={{ textAlign:"center", margin:"10px 0 4px" }}>
                <span className="disp" style={{ fontSize:15, color:"var(--ink-soft)", verticalAlign:"top", marginRight:2 }}>QAR</span>
                <span className="disp" style={{ fontSize:28, fontWeight:700 }}>{t.annualFee.toLocaleString()}</span>
              </div>
              <div style={{ textAlign:"center", fontSize:11.5, color:"var(--ink-soft)", marginBottom:16 }}>per year</div>
              <div style={{ borderTop:"1px solid var(--hair)", paddingTop:14 }}>
                {rows.map(r => (
                  <div key={r.label} style={{ display:"flex", gap:8, alignItems:"flex-start", marginBottom:10, fontSize:12.5 }}>
                    {r.value ? <Check size={14} style={{ color:"var(--success)", flexShrink:0, marginTop:1 }}/> : <span style={{width:14,flexShrink:0,textAlign:"center",color:"var(--hair)"}}>—</span>}
                    <span style={{ color: r.value ? "var(--ink)" : "var(--ink-soft)" }}><strong style={{fontWeight:500}}>{r.label}:</strong> {r.value || "Not included"}</span>
                  </div>
                ))}
              </div>
              {isAdmin && (
                <div style={{ display:"flex", gap:6, justifyContent:"center", marginTop:14, paddingTop:14, borderTop:"1px solid var(--hair)" }}>
                  <button className="btn btn-sm" onClick={()=>startEdit(t)}>Edit</button>
                  {plan.tiers.length > 1 && <button className="btn btn-sm btn-ghost" style={{color:"var(--danger)"}} onClick={()=>setRemoveTier(t.name)}><Trash2 size={12}/></button>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isAdmin && (
        <button className="btn btn-sm" style={{ marginTop: 16 }} onClick={()=>setAddingTier(true)}><Plus size={13}/> Add tier</button>
      )}

      <div className="agw-card" style={{ marginTop: 18 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <strong style={{ fontSize:13 }}>Terms & Conditions</strong>
          {isAdmin && <button className="btn btn-sm btn-ghost" onClick={()=>{ setTermsText(plan.terms.join("\n")); setEditingTerms(true); }}><Pencil size={12}/> Edit</button>}
        </div>
        {plan.terms.length === 0 ? <div className="side-note">No terms added yet.</div> : (
          <ol style={{ margin:"10px 0 0", paddingLeft:18, fontSize:12.5, lineHeight:1.9, color:"var(--ink-soft)" }}>
            {plan.terms.map((t,i) => <li key={i}>{t}</li>)}
          </ol>
        )}
      </div>

      {addingTier && (
        <Modal title="Add tier" sub={selected} onClose={()=>setAddingTier(false)}>
          <div className="field"><label>Tier name</label><input value={newTierName} onChange={e=>setNewTierName(e.target.value)} placeholder="e.g. Platinum" autoFocus /></div>
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
            <button className="btn" onClick={()=>setAddingTier(false)}>Cancel</button>
            <button className="btn btn-primary" disabled={!newTierName.trim()} onClick={()=>{
              dispatch({type:"ADD_PLAN_TIER", plan:selected, tierName:newTierName.trim()});
              setAddingTier(false); setNewTierName("");
            }}>Add tier</button>
          </div>
        </Modal>
      )}

      {editingTerms && (
        <Modal title="Edit Terms & Conditions" sub={selected} onClose={()=>setEditingTerms(false)}>
          <div className="field"><label>One term per line — numbered automatically</label>
            <textarea rows={8} value={termsText} onChange={e=>setTermsText(e.target.value)} placeholder="100% of the fee to be paid in advance..." />
          </div>
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
            <button className="btn" onClick={()=>setEditingTerms(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={()=>{
              dispatch({type:"UPDATE_SUBSCRIPTION_PLAN_META", plan:selected, payload:{terms: termsText.split("\n").map(t=>t.trim()).filter(Boolean)}});
              setEditingTerms(false);
            }}>Save changes</button>
          </div>
        </Modal>
      )}

      {editTier && form && (
        <Modal title={`Edit ${editTier} tier`} onClose={()=>{setEditTier(null); setForm(null);}} width={560}>
          <div className="row2">
            <div className="field"><label>Annual fee (QAR)</label><input type="number" value={form.annualFee} onChange={e=>setForm({...form,annualFee:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
            <div className="field"><label>Company size (optional)</label><input value={form.companySize||""} onChange={e=>setForm({...form,companySize:e.target.value})} /></div>
          </div>
          <div className="row2">
            <div className="field"><label>Transactions included (optional)</label><input type="number" value={form.transactionsIncluded||""} onChange={e=>setForm({...form,transactionsIncluded:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
            <div className="field"><label>Hukoomi services (optional)</label><input value={form.hukoomiServices||""} onChange={e=>setForm({...form,hukoomiServices:e.target.value})} /></div>
          </div>
          <div className="row3">
            <div className="field"><label>Training sessions</label><input type="number" value={form.trainingSessions||""} onChange={e=>setForm({...form,trainingSessions:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
            <div className="field"><label>Rate per session</label><input type="number" value={form.trainingRate||""} onChange={e=>setForm({...form,trainingRate:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
            <div className="field"><label>Team members</label><input type="number" value={form.trainingTeamMembers||""} onChange={e=>setForm({...form,trainingTeamMembers:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
          </div>
          <div className="row3">
            <div className="field"><label>Legal advising sessions</label><input type="number" value={form.legalAdvising||""} onChange={e=>setForm({...form,legalAdvising:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
            <div className="field"><label>Translation pages</label><input type="number" value={form.translationPages||""} onChange={e=>setForm({...form,translationPages:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
            <div className="field"><label>Dedicated PRO officer</label>
              <select value={form.dedicatedPro ? "yes":"no"} onChange={e=>setForm({...form,dedicatedPro:e.target.value==="yes"})}>
                <option value="no">No</option><option value="yes">Yes</option>
              </select>
            </div>
          </div>
          <div className="field"><label>Additional features (optional — one per line, "Label: Value")</label>
            <textarea rows={3} value={form.extraFeaturesText} onChange={e=>setForm({...form,extraFeaturesText:e.target.value})} placeholder="Coverage: Office Space Assistance - Consultation" />
          </div>
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
            <button className="btn" onClick={()=>{setEditTier(null); setForm(null);}}>Cancel</button>
            <button className="btn btn-primary" onClick={save}>Save changes</button>
          </div>
        </Modal>
      )}

      {addingService && <AddServiceModal dispatch={dispatch} onClose={()=>setAddingService(false)} onCreated={(name)=>setSelected(name)} />}
      {removePlan && <ConfirmModal title={`Remove ${removePlan}?`} body="This deletes the service and all of its tiers. Existing customer subscriptions to it will keep their data but the plan definition will be gone." onConfirm={()=>{ dispatch({type:"DELETE_SUBSCRIPTION_PLAN", name:removePlan}); setSelected(planNames.find(n=>n!==removePlan)); }} onClose={()=>setRemovePlan(null)} />}
      {removeTier && <ConfirmModal title={`Remove ${removeTier} tier?`} body="This can't be undone." onConfirm={()=>dispatch({type:"DELETE_PLAN_TIER", plan:selected, tierName:removeTier})} onClose={()=>setRemoveTier(null)} />}
    </div>
  );
}

function AddServiceModal({ dispatch, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  return (
    <Modal title="Add subscription service" sub="Creates a new service with one starting tier — edit it afterward to fill in pricing and features." onClose={onClose}>
      <div className="field"><label>Service name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Office Space Assistance" autoFocus /></div>
      <div className="field"><label>Description</label><textarea rows={2} value={description} onChange={e=>setDescription(e.target.value)} placeholder="What this service covers, and how it renews..." /></div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!name.trim()} onClick={()=>{
          dispatch({type:"ADD_SUBSCRIPTION_PLAN", name:name.trim(), description});
          onClose();
          if (onCreated) onCreated(name.trim());
        }}>Create service</button>
      </div>
    </Modal>
  );
}

function NewSubscriptionModal({ state, dispatch, onClose }) {
  const planNames = Object.keys(state.subscriptionPlans);
  const [planName, setPlanName] = useState(planNames[0]);
  const plan = state.subscriptionPlans[planName];
  const [customer, setCustomer] = useState("");
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [tierName, setTierName] = useState(plan.tiers[0]?.name || "");
  const [startDate, setStartDate] = useState(daysFromNow(0));
  const [alsoInvoice, setAlsoInvoice] = useState(true);
  const tier = plan.tiers.find(t => t.name === tierName) || plan.tiers[0];
  const expiryDate = new Date(new Date(startDate).setFullYear(new Date(startDate).getFullYear()+1)).toISOString().slice(0,10);

  const switchPlan = (name) => { setPlanName(name); setTierName(state.subscriptionPlans[name].tiers[0]?.name || ""); };

  return (
    <Modal title="New subscription" sub="Pick a service and tier — renews yearly." onClose={onClose} width={560}>
      <div className="field">
        <label>Customer</label>
        <div style={{ display:"flex", gap:6 }}>
          <input list="sub-customer-options" value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="Type or pick a customer" style={{ flex:1 }} />
          <button type="button" className="btn btn-sm" onClick={()=>setShowNewCustomer(true)} title="Create new customer"><Plus size={13}/></button>
        </div>
        <datalist id="sub-customer-options">{state.customers.map(c=><option key={c.id} value={c.name} />)}</datalist>
      </div>
      {showNewCustomer && <NewCustomerModal dispatch={dispatch} onClose={()=>setShowNewCustomer(false)} onCreated={(name)=>setCustomer(name)} />}

      <div className="row2">
        <div className="field"><label>Service</label>
          <select value={planName} onChange={e=>switchPlan(e.target.value)}>
            {planNames.map(n=><option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div className="field"><label>Tier</label>
          <select value={tierName} onChange={e=>setTierName(e.target.value)}>
            {plan.tiers.map(t=><option key={t.name} value={t.name}>{t.name} — {money(t.annualFee)}/year</option>)}
          </select>
        </div>
      </div>

      {tier && (
        <div className="agw-card" style={{ fontSize:12.5, lineHeight:1.8 }}>
          {tier.companySize && <div><strong>{tier.companySize}</strong></div>}
          {tier.transactionsIncluded !== undefined && <div>{tier.transactionsIncluded} transactions included{tier.hukoomiServices ? ` · ${tier.hukoomiServices}` : ""}</div>}
          {(tier.trainingSessions !== undefined || tier.translationPages !== undefined) && (
            <div>{tier.trainingSessions !== undefined && `Training: ${tier.trainingSessions} sessions (${tier.trainingTeamMembers||1} team member${(tier.trainingTeamMembers||1)>1?"s":""})`}{tier.translationPages !== undefined && ` · Translation: ${tier.translationPages} pages`}</div>
          )}
          {(tier.legalAdvising !== undefined || tier.dedicatedPro !== undefined) && (
            <div>{tier.legalAdvising !== undefined && `Legal advising: ${tier.legalAdvising>0 ? `${tier.legalAdvising} session`:"—"}`}{tier.dedicatedPro !== undefined && ` · ${tier.dedicatedPro ? "Dedicated PRO officer" : "No dedicated PRO officer"}`}</div>
          )}
          {(tier.extraFeatures||[]).map((f,i) => <div key={i}>{f.label}: {f.value}</div>)}
        </div>
      )}

      <div className="row2">
        <div className="field"><label>Start date</label><input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} /></div>
        <div className="field"><label>Expiry (12 months)</label><input type="date" value={expiryDate} disabled style={{background:"var(--page)"}} /></div>
      </div>

      <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, marginTop:4 }}>
        <input type="checkbox" checked={alsoInvoice} onChange={e=>setAlsoInvoice(e.target.checked)} />
        Also raise an invoice for the annual fee ({money(tier?.annualFee||0)})
      </label>

      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!customer.trim() || !tier} onClick={()=>{
          dispatch({ type:"ADD_SUBSCRIPTION", alsoInvoice, payload:{
            customer: customer.trim(), plan: planName, tier: tierName, annualFee: tier.annualFee,
            startDate, expiryDate,
          }});
          onClose();
        }}>Create subscription</button>
      </div>
    </Modal>
  );
}

function EditSubscriptionModal({ subscription: sub, state, dispatch, onClose }) {
  const plan = state.subscriptionPlans[sub.plan];
  const [form, setForm] = useState({ tier: sub.tier, startDate: sub.startDate, expiryDate: sub.expiryDate, status: sub.status });
  return (
    <Modal title={`Edit ${sub.id}`} sub={sub.customer} onClose={onClose}>
      <div className="field"><label>Tier</label>
        <select value={form.tier} onChange={e=>setForm({...form,tier:e.target.value})}>
          {plan.tiers.map(t=><option key={t.name} value={t.name}>{t.name}</option>)}
        </select>
      </div>
      <div className="row2">
        <div className="field"><label>Start date</label><input type="date" value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})} /></div>
        <div className="field"><label>Expiry date</label><input type="date" value={form.expiryDate} onChange={e=>setForm({...form,expiryDate:e.target.value})} /></div>
      </div>
      <div className="field"><label>Status</label>
        <select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>
          {["Active","Cancelled"].map(s=><option key={s}>{s}</option>)}
        </select>
      </div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={()=>{
          const tierDef = plan.tiers.find(t=>t.name===form.tier);
          dispatch({type:"UPDATE_SUBSCRIPTION", id:sub.id, payload:{...form, annualFee: tierDef.annualFee}});
          onClose();
        }}>Save changes</button>
      </div>
    </Modal>
  );
}

function SubscriptionDetailModal({ subscription: sub, state, dispatch, isAdmin, onClose }) {
  const tier = state.subscriptionPlans[sub.plan]?.tiers.find(t=>t.name===sub.tier);
  const status = subStatusOf(sub);
  const [renewing, setRenewing] = useState(false);
  const [editing, setEditing] = useState(false);
  const confirm = useConfirm();
  const txUsed = subTransactionsUsed(sub, state);
  const txOver = tier && txUsed > tier.transactionsIncluded;
  // Same exclusions as subTransactionsUsed (including Extra Jobs — a sales-order-billed job isn't
  // one of the plan's included transactions) — kept in sync since this list's length is what the
  // "N job cards linked" caption below reports right next to that same meter.
  const linkedJobs = state.jobCards.filter(j => sameSubCustomer(j, sub) && j.status !== "Cancelled" && j.service !== sub.plan && !j.salesOrderId && (j.statusLog?.[0]?.at || sub.startDate) >= sub.startDate);
  // Office Space Assistance (and any future plan without transaction/training/etc. allowances)
  // has no meaningful "usage" to meter — its tier row is all nulls apart from the fee. Showing
  // the Job Card meter there just reads as a permanently-stuck "0/—" with no real signal.
  const hasUsageMeters = tier && tier.transactionsIncluded != null;

  // Prefer the linked customer_id — a name match alone missed this customer entirely whenever the
  // stored name differed by so much as trailing whitespace (see sameSubCustomer above).
  const customer = state.customers.find(c => sub.customerId ? c.id === sub.customerId : c.name === sub.customer);
  const daysToRenewal = daysBetween(daysFromNow(0), sub.expiryDate);
  const kycDocs = customer?.docs || [];
  // Both open the reviewer's own email/WhatsApp app with the message pre-filled, mirroring the
  // wa.me pattern already used elsewhere in the app (Data Manager outreach) — there's no ad-hoc
  // customer email/SMS pipeline through the backend, so this is sent by the staff member directly
  // rather than silently claiming to send on their behalf.
  const renewalMessage = `Hi ${customer?.contact || sub.customer}, this is a reminder that your ${sub.plan} (${sub.tier}) subscription with Address Gateway renews on ${fmtDate(sub.expiryDate)}. Let us know if you'd like help with the renewal.`;
  // Only the email uses the editable template (Settings > Email Templates) — WhatsApp keeps the
  // plain reminder text above, which isn't part of that scope.
  const renewalEmailTpl = emailTemplateFor(state, "subscription_renewal", {
    contactName: customer?.contact || sub.customer, plan: sub.plan, tier: sub.tier, customer: sub.customer, expiryDate: fmtDate(sub.expiryDate),
  }, { subject: `${sub.plan} renewal — ${sub.customer}`, body: renewalMessage });
  const sendEmail = () => {
    if (!customer?.email) { alert("No email on file for this customer — add one on their profile first."); return; }
    window.open(`mailto:${customer.email}?subject=${encodeURIComponent(renewalEmailTpl.subject)}&body=${encodeURIComponent(renewalEmailTpl.body)}`, "_blank");
  };
  const sendWhatsapp = () => {
    const mobile = customer?.contactMobile || customer?.phone;
    if (!mobile) { alert("No mobile number on file for this customer — add one on their profile first."); return; }
    window.open(`https://wa.me/${normPhone(mobile)}?text=${encodeURIComponent(renewalMessage)}`, "_blank");
  };

  const meter = (label, used, included, danger) => {
    const pct = included > 0 ? Math.min(100, Math.round((used/included)*100)) : 0;
    return (
      <div style={{ marginBottom: 10 }}>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:12.5, marginBottom:4 }}>
          <span>{label}</span><span className="mono" style={{ color: danger ? "var(--danger)" : "inherit" }}>{used}/{included}{danger && ` (+${used-included} over)`}</span>
        </div>
        <div style={{ height:6, background:"var(--page)", borderRadius:6, overflow:"hidden" }}>
          <div style={{ width:`${pct}%`, height:"100%", background: danger || pct>=100 ? "var(--danger)" : "var(--brand)" }} />
        </div>
      </div>
    );
  };

  return (
    <Modal title={sub.id} sub={`${sub.customer} — ${sub.plan}, ${sub.tier}`} onClose={onClose} width={560}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
        <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>{fmtDate(sub.startDate)} – {fmtDate(sub.expiryDate)}</span>
        <Stamp tone={subStatusTone(status)}>{status}</Stamp>
      </div>

      {hasUsageMeters && (
        <div className="agw-card" style={{ marginBottom: 16 }}>
          <strong style={{ fontSize:13, display:"block", marginBottom:10 }}>Usage this cycle</strong>
          {meter("Transactions (Job Cards)", txUsed, tier.transactionsIncluded, txOver)}
          <div style={{ fontSize:11, color:"var(--ink-soft)", marginTop:-6, marginBottom:12 }}>Counted automatically — one Job Card created for this customer since {fmtDate(sub.startDate)} = one transaction. {linkedJobs.length} job card{linkedJobs.length!==1?"s":""} linked.</div>
          {tier.trainingSessions != null && meter("Training sessions", sub.trainingSessionsUsed, tier.trainingSessions)}
          {tier.legalAdvising > 0 && meter("Legal advising", sub.legalAdvisingUsed, tier.legalAdvising)}
          {tier.translationPages != null && meter("Translation pages", sub.translationPagesUsed, tier.translationPages)}
        </div>
      )}
      {txOver && (
        <div className="side-note" style={{ marginTop:-8, marginBottom:16 }}>
          <AlertTriangle size={13} style={{verticalAlign:-2, marginRight:4}}/>Over the included transaction limit — extra job cards are billed separately at the standard rate per the package Terms & Conditions.
        </div>
      )}

      <div className="agw-card" style={{ marginBottom: 16 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
          <strong style={{ fontSize:13 }}>Company KYC & renewal</strong>
          <span style={{ fontSize:11.5, color: daysToRenewal <= 30 ? "var(--danger)" : "var(--ink-soft)" }}>
            Next renewal: <strong className="mono">{fmtDate(sub.expiryDate)}</strong>{daysToRenewal >= 0 ? ` (${daysToRenewal}d)` : " (overdue)"}
          </span>
        </div>
        {kycDocs.length === 0 ? (
          <div style={{ fontSize:12.5, color:"var(--ink-soft)" }}>No KYC documents on file for {sub.customer} yet.</div>
        ) : (
          kycDocs.map(d => {
            const st = docState(d.expiry);
            return (
              <div key={d.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"6px 0", borderBottom:"1px solid var(--hair)", fontSize:12.5 }}>
                <span>{d.type}</span>
                <Stamp tone={st.cls.replace("stamp-","")}>{st.label}</Stamp>
              </div>
            );
          })
        )}
        <div style={{ display:"flex", gap:8, marginTop: 12 }}>
          <button className="btn btn-sm" onClick={sendEmail}><Mail size={13}/> Send email</button>
          <button className="btn btn-sm" onClick={sendWhatsapp}><MessageCircle size={13}/> Send WhatsApp</button>
        </div>
      </div>

      {isAdmin && hasUsageMeters && (
        <div className="agw-card" style={{ marginBottom: 16 }}>
          <strong style={{ fontSize:13, display:"block", marginBottom:8 }}>Log usage</strong>
          <p className="modal-sub" style={{ marginTop:0, marginBottom:8 }}>Transactions are tracked automatically from Job Cards — only these still need manual logging.</p>
          <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
            {tier.trainingSessions != null && <button className="btn btn-sm" onClick={()=>dispatch({type:"LOG_SUBSCRIPTION_USAGE", id:sub.id, field:"trainingSessionsUsed", amount:1})}>+1 training session</button>}
            {tier.legalAdvising > 0 && <button className="btn btn-sm" onClick={()=>dispatch({type:"LOG_SUBSCRIPTION_USAGE", id:sub.id, field:"legalAdvisingUsed", amount:1})}>+1 legal advising</button>}
            {tier.translationPages != null && <button className="btn btn-sm" onClick={()=>dispatch({type:"LOG_SUBSCRIPTION_USAGE", id:sub.id, field:"translationPagesUsed", amount:1})}>+1 translation page</button>}
          </div>
        </div>
      )}

      {isAdmin && (
        <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
          {/* Available even when Cancelled — its Status field is the only way to fix a wrong date
              or reactivate a mistakenly-cancelled subscription; Renew/Cancel below don't apply
              to an already-cancelled one, so those stay conditional. */}
          <button className="btn" onClick={()=>setEditing(true)}><Pencil size={13}/> Edit dates & tier</button>
          {status !== "Cancelled" && <button className="btn btn-primary" onClick={()=>setRenewing(true)}><Repeat size={13}/> Renew for 12 months</button>}
          {status !== "Cancelled" && <button className="btn" style={{color:"var(--danger)"}} onClick={async ()=>{
            if (await confirm({ title:"Cancel this subscription?", body:`${sub.customer} — ${sub.plan} (${sub.tier}). This stops future renewals; it can't be undone from here.`, confirmLabel:"Cancel subscription" })) {
              dispatch({type:"UPDATE_SUBSCRIPTION", id:sub.id, payload:{status:"Cancelled"}}); onClose();
            }
          }}>Cancel subscription</button>}
        </div>
      )}

      {renewing && <RenewSubscriptionModal subscription={sub} dispatch={dispatch} onClose={()=>{setRenewing(false); onClose();}} />}
      {editing && <EditSubscriptionModal subscription={sub} state={state} dispatch={dispatch} onClose={()=>setEditing(false)} />}
    </Modal>
  );
}

function RenewSubscriptionModal({ subscription: sub, dispatch, onClose }) {
  const [startDate, setStartDate] = useState(daysFromNow(0));
  const [alsoInvoice, setAlsoInvoice] = useState(true);
  const expiryDate = new Date(new Date(startDate).setFullYear(new Date(startDate).getFullYear()+1)).toISOString().slice(0,10);
  return (
    <Modal title={`Renew ${sub.id}`} sub={`${sub.customer} — ${sub.tier}, resets usage counters`} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>New start date</label><input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} /></div>
        <div className="field"><label>New expiry</label><input type="date" value={expiryDate} disabled style={{background:"var(--page)"}} /></div>
      </div>
      <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13 }}>
        <input type="checkbox" checked={alsoInvoice} onChange={e=>setAlsoInvoice(e.target.checked)} />
        Also raise an invoice for the renewal fee ({money(sub.annualFee)})
      </label>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={()=>{ dispatch({type:"RENEW_SUBSCRIPTION", id:sub.id, startDate, expiryDate, alsoInvoice}); onClose(); }}>Confirm renewal</button>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* SALES ORDERS                                                            */
/* ---------------------------------------------------------------------- */

function OrdersPage({ state, dispatch, role, highlightId, onHighlightHandled, setPage, onInvoiceCreated, glassTheme }) {
  // This backend onboards a sales order in one atomic step (creates the invoice AND the first
  // job card together — see /api/sales-orders/:id/onboard) rather than the prototype's separate
  // "Confirmed -> Invoiced -> Client Onboarded" stages, and sales_orders itself has no status
  // column. Whether one's already been onboarded is derived from whether an invoice referencing
  // it exists.
  const isOnboarded = (soId) => state.invoices.some(inv => inv.salesOrderId === soId);
  const isAdmin = ADMIN_LIKE.includes(role);
  const canOnboard = isAccountsOrAdmin(role);
  const [removeSo, setRemoveSo] = useState(null);
  const [pdfSo, setPdfSo] = useState(null);
  const [query, setQuery] = useState("");
  const [onboardingId, setOnboardingId] = useState(null);
  // Same filter set as Quotations/Customers & KYC — period, Sales Person, plus this page's own
  // Fee Type/Status columns.
  const { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range } = usePeriod("all");
  const [salesPersonFilter, setSalesPersonFilter] = useState("");
  const [feeTypeFilter, setFeeTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const periodFiltered = state.salesOrders.filter(so => inRange(so.createdAt, range));
  const salesPersonOptions = [...new Set(periodFiltered.map(so => so.salesPerson).filter(Boolean))].sort();
  const rows = periodFiltered
    .filter(so => !salesPersonFilter || so.salesPerson === salesPersonFilter)
    .filter(so => !feeTypeFilter || (so.feeType || "Professional Fee") === feeTypeFilter)
    .filter(so => !statusFilter || (isOnboarded(so.id) ? "Onboarded" : "Pending onboarding") === statusFilter)
    .filter(so => [so.customer, so.id, so.service].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const pg = usePagination(rows);
  useEffect(() => {
    if (!highlightId) return;
    const el = document.getElementById(`so-row-${highlightId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightId, rows.length]);
  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:8 }}>
        <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
          <PeriodFilter period={period} setPeriod={setPeriod} customFrom={customFrom} setCustomFrom={setCustomFrom} customTo={customTo} setCustomTo={setCustomTo} />
          <select value={salesPersonFilter} onChange={e=>setSalesPersonFilter(e.target.value)} style={{ maxWidth:190 }}>
            <option value="">All sales persons</option>
            {salesPersonOptions.map(sp=><option key={sp} value={sp}>{sp}</option>)}
          </select>
          <select value={feeTypeFilter} onChange={e=>setFeeTypeFilter(e.target.value)} style={{ maxWidth:170 }}>
            <option value="">All fee types</option>
            <option value="Professional Fee">Professional Fee</option>
            <option value="Government Fee">Government Fee</option>
          </select>
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} style={{ maxWidth:190 }}>
            <option value="">All statuses</option>
            <option value="Onboarded">Onboarded</option>
            <option value="Pending onboarding">Pending onboarding</option>
          </select>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          <div style={{ position:"relative", maxWidth: 260, flex:1 }}>
            <Search size={15} style={{ position:"absolute", left:12, top:9, color:"var(--ink-soft)" }} />
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search sales orders"
              style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"7px 12px 7px 34px", fontSize:13, background:"var(--surface)" }} />
          </div>
          <button className="btn btn-sm" onClick={()=>exportCSV("sales-orders.csv",
            ["Order ID","Created","Customer","Sales Person","Service","Fee Type","Amount (QAR)","Status"],
            rows.map(so=>[so.id, so.createdAt, so.customer, so.salesPerson||"", so.service, so.feeType||"Professional Fee", so.amount, isOnboarded(so.id)?"Onboarded":"Pending onboarding"]))}>
            <Download size={13}/> Export
          </button>
        </div>
      </div>
      <div>
      {rows.length === 0 ? <div className="agw-card"><Empty icon={ShoppingCart} text="No sales orders yet — approve a quotation to create one." /></div> : (
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {pg.pageRows.map((so, i) => {
          const onboarded = isOnboarded(so.id);
          const isHighlighted = highlightId === so.id;
          return (
          <div key={so.id} id={`so-row-${so.id}`} className="agw-card"
            style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap",
              ...(isHighlighted ? { background:"var(--gold-tint)", boxShadow:"inset 3px 0 0 var(--gold)" } : {}) }}
            onClick={isHighlighted ? () => onHighlightHandled?.() : undefined}>
            <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
            <div style={{ flex:"1 1 180px", minWidth:0 }}>
              <div className="mono" style={{ fontSize:13 }}>{so.id}</div>
              <div style={{ fontSize:12, color:"var(--ink-soft)" }}>{so.customer}</div>
            </div>
            <div style={{ flex:"1 1 200px", minWidth:0, fontSize:12, color:"var(--ink-soft)" }}>
              <EditableCreatedDate value={so.createdAt} canEdit={canOnboard}
                onSave={(createdAt) => dispatch({ type: "UPDATE_SALES_ORDER", id: so.id, payload: { createdAt } })} /> · {so.salesPerson || "—"} · {so.service}
              {so.packageTier && <span className="pill" style={{ marginLeft:6, background:"var(--gold-tint)", color:"var(--gold-dark)", fontSize:10 }}>{so.packageTier}</span>}
            </div>
            <Stamp tone={so.feeType==="Government Fee" ? "neutral" : "success"}>{so.feeType || "Professional Fee"}</Stamp>
            <span className="mono" style={{fontSize:13}}>{money(so.amount)}</span>
            <Stamp tone={onboarded ? "success" : "warning"}>{onboarded ? "Onboarded" : "Pending onboarding"}</Stamp>
            <span style={{ display:"flex", gap:6, alignItems:"center", flexWrap:"wrap", marginLeft:"auto" }} onClick={e=>e.stopPropagation()}>
              {!onboarded && canOnboard && <button className="btn btn-sm btn-primary" disabled={onboardingId===so.id} onClick={async ()=>{
                setOnboardingId(so.id);
                try {
                  const r = await dispatch({type:"ONBOARD_CLIENT", salesOrderId:so.id});
                  if (r?.invoiceId) { onInvoiceCreated?.(r.invoiceId); setPage?.("invoices"); }
                } finally {
                  setOnboardingId(null);
                }
              }}>{onboardingId===so.id ? "Onboarding…" : "Onboard client → create invoice & job"}</button>}
              {!onboarded && !canOnboard && <span className="pill">Awaiting Accounts</span>}
              {onboarded && <span className="pill"><BadgeCheck size={12} style={{verticalAlign:-2}}/> Invoice & job card created</span>}
              <button className="btn btn-sm btn-ghost" onClick={()=>setPdfSo(so)}><FileText size={13}/> PDF</button>
              {isAdmin && <RowActions onRemove={()=>setRemoveSo(so)} />}
            </span>
          </div>
        );})}
      </div>)}
      <PaginationBar {...pg} />
      {removeSo && <ConfirmModal title={`Remove sales order ${removeSo.id}?`} body={`${removeSo.customer} — ${money(removeSo.amount)}. Any invoice or job card already created from it is kept, just unlinked. This can't be undone.`}
        onConfirm={()=>{ dispatch({type:"DELETE_SALES_ORDER", id:removeSo.id}); setRemoveSo(null); }} onClose={()=>setRemoveSo(null)} />}
      {pdfSo && <SalesOrderPdfModal salesOrder={pdfSo} onboarded={isOnboarded(pdfSo.id)} items={state.quotations.find(q=>q.id===pdfSo.quotationId)?.items || []} role={role} onClose={()=>setPdfSo(null)} />}
      </div>
    </div>
  );
}

// Diagonal, low-opacity stamp overlaid on the on-screen Sales Order / Invoice previews for anyone
// who isn't Accounts/Admin — mirrors the same watermark PDFKit draws into the actual downloadable
// PDF for those roles (see drawWatermark in src/utils/pdfCommon.js), so the on-screen "view" and
// the real file (if ever fetched directly) always agree.
function PdfWatermarkOverlay() {
  return (
    <div style={{
      position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center",
      pointerEvents:"none", overflow:"hidden", zIndex:1,
    }}>
      <span style={{
        transform:"rotate(-35deg)", fontSize:44, fontWeight:700, letterSpacing:"0.04em",
        color:"#C0392B", opacity:0.15, whiteSpace:"nowrap",
      }}>INTERNAL USE ONLY</span>
    </div>
  );
}

function SalesOrderPdfModal({ salesOrder: so, onboarded, items=[], role, onClose }) {
  const [downloading, setDownloading] = useState(false);
  const canDownload = isAccountsOrAdmin(role);
  const profFee = Number(so.professionalFeeAmount ?? so.amount);
  const govFee = Math.max(0, so.amount - profFee);
  const isMixed = govFee > 0.005 && profFee > 0.005;
  const feeTypeLabel = isMixed ? "Professional + Government Fee" : (so.feeType || "Professional Fee");

  return (
    <Modal title={`Sales Order — ${so.id}`} sub={so.customer} onClose={onClose} width={720}>
      <div className="doc-paper" style={{ position:"relative" }}>
        {!canDownload && <PdfWatermarkOverlay />}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:24 }}>
          <div>
            <div className="disp" style={{ fontSize:28, fontWeight:500, letterSpacing:"-.01em" }}>SALES ORDER</div>
            <div className="mono" style={{ fontSize:12, color:"var(--ink-soft)", marginTop:4 }}>Order# {so.id}</div>
          </div>
          <div style={{ textAlign:"right" }}>
            <div style={{ display:"inline-block", textAlign:"right" }}><BrandLogo scale={1} /></div>
            <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:8, lineHeight:1.6 }}>
              Address Gateway Building<br/>D Ring Road, Doha, Qatar<br/>Call: 44434912, Email : startup@addressgateway.com<br/>www.addressgateway.com
            </div>
          </div>
        </div>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20 }}>
          <div>
            <div style={{ fontSize:12, color:"var(--ink-soft)" }}>Order Date :</div>
            <div style={{ fontSize:13, marginTop:2 }}>{fmtDate(so.createdAt)}</div>
          </div>
          <div style={{ textAlign:"right" }}>
            <div style={{ fontSize:12, color:"var(--ink-soft)" }}>Bill To</div>
            <div style={{ fontSize:13.5, fontWeight:500, marginTop:2 }}>{so.customer}</div>
          </div>
        </div>
        {so.quotationId && <div style={{ fontSize:12.5, marginBottom:8 }}><span style={{color:"var(--ink-soft)"}}>Quotation Ref :</span> {so.quotationId}</div>}
        <div style={{ fontSize:12.5, marginBottom:8 }}><span style={{color:"var(--ink-soft)"}}>Service :</span> {so.service || "-"}</div>
        <div style={{ fontSize:12.5, marginBottom:20 }}><span style={{color:"var(--ink-soft)"}}>Fee Type :</span> {feeTypeLabel}</div>

        {items.length > 0 && (
          <table className="agw-table" style={{ marginBottom: 12 }}>
            <thead><tr><th>Category</th><th>Item & description</th><th>Qty</th><th>Rate</th><th>Disc.</th><th>Amount</th></tr></thead>
            <tbody>
              {items.map((it,i)=>(
                <tr key={i}>
                  <td style={{fontSize:11.5, color:"var(--ink-soft)"}}>{it.category || "—"}</td>
                  <td>{it.description || it.service}<NoteLines note={it.note} style={{fontSize:11, color:"var(--ink-soft)"}} bullet={!isGovFeeLine(it, so.feeType)} /></td>
                  <td>{it.qty}</td><td className="mono">{money(it.price)}</td>
                  <td>{it.discountPct||0}%</td><td className="mono">{money(it.qty*it.price*(1-(it.discountPct||0)/100))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:12 }}>
          <table style={{ fontSize:13 }}>
            <tbody>
              {isMixed && <>
                <tr><td style={{ padding:"4px 16px 4px 0", color:"var(--ink-soft)" }}>Professional Fee Amount</td><td className="mono" style={{ padding:"4px 0", textAlign:"right" }}>{money(profFee)}</td></tr>
                <tr><td style={{ padding:"4px 16px 4px 0", color:"var(--ink-soft)" }}>Government Fee Amount</td><td className="mono" style={{ padding:"4px 0", textAlign:"right" }}>{money(govFee)}</td></tr>
              </>}
              {(so.orderDiscount||0) > 0 && <tr><td style={{ padding:"4px 16px 4px 0", color:"var(--ink-soft)" }}>Order Discount</td><td className="mono" style={{ padding:"4px 0", textAlign:"right" }}>(-) {money(so.orderDiscount)}</td></tr>}
              <tr style={{ background:"var(--page)" }}><td style={{ padding:"7px 16px 7px 0", fontWeight:600 }}>Total Amount</td><td className="mono" style={{ padding:"7px 0", textAlign:"right", fontWeight:600 }}>{money(so.amount)}</td></tr>
            </tbody>
          </table>
        </div>
        {isMixed && <div style={{ fontSize:10.5, color:"var(--ink-soft)", marginBottom:16 }}>The Government Fee portion is a pass-through charge — excluded from Address Gateway's business volume and incentive calculations.</div>}
        <div style={{ borderTop:"1px solid var(--hair)", paddingTop:10, fontSize:12.5 }}>
          <span style={{color:"var(--ink-soft)"}}>Status :</span> {onboarded ? "Onboarded" : "Pending onboarding"}
        </div>
      </div>
      {canDownload ? (
        <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 14 }}>
          <button className="btn btn-sm" disabled={downloading} onClick={async ()=>{
            setDownloading(true);
            try {
              const blob = await api.salesOrders.downloadPdf(so.id);
              downloadBlob(`SalesOrder-${so.id}.pdf`, blob);
            } finally {
              setDownloading(false);
            }
          }}><Download size={13}/> {downloading ? "Generating…" : "Download PDF"}</button>
        </div>
      ) : (
        <div className="side-note" style={{marginTop:14}}>Internal viewing only — this document isn't available for download on your account.</div>
      )}
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* INVOICES                                                                */
/* ---------------------------------------------------------------------- */

function InvoicesPage({ state, dispatch, role, highlightId, onHighlightHandled, setPage, onJobCardTarget, glassTheme }) {
  const [pay, setPay] = useState(null);
  const [refundFor, setRefundFor] = useState(null);
  const [editInvoice, setEditInvoice] = useState(null);
  const [history, setHistory] = useState(null);
  const [emailFor, setEmailFor] = useState(null);
  const [removeInvoice, setRemoveInvoice] = useState(null);
  const [pdfInvoice, setPdfInvoice] = useState(null);
  const isAdmin = ADMIN_LIKE.includes(role);
  const canRecordPayment = isAccountsOrAdmin(role);
  const [query, setQuery] = useState("");
  // Same filter set as Quotations/Customers & KYC — period, Sales Person, plus this page's own
  // Fee Type/Status columns.
  const { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range } = usePeriod("all");
  const [salesPersonFilter, setSalesPersonFilter] = useState("");
  const [feeTypeFilter, setFeeTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const periodFiltered = state.invoices.filter(inv => inRange(inv.createdAt, range));
  const salesPersonOptions = [...new Set(periodFiltered.map(inv => inv.salesPerson).filter(Boolean))].sort();
  const rows = periodFiltered
    .filter(inv => !salesPersonFilter || inv.salesPerson === salesPersonFilter)
    .filter(inv => !feeTypeFilter || (inv.feeType || "Professional Fee") === feeTypeFilter)
    .filter(inv => !statusFilter || inv.status === statusFilter)
    .filter(inv => [inv.customer, inv.id, inv.service].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const pg = usePagination(rows);
  useEffect(() => {
    if (!highlightId) return;
    const el = document.getElementById(`inv-row-${highlightId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightId, rows.length]);

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:8 }}>
        <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
          <PeriodFilter period={period} setPeriod={setPeriod} customFrom={customFrom} setCustomFrom={setCustomFrom} customTo={customTo} setCustomTo={setCustomTo} />
          <select value={salesPersonFilter} onChange={e=>setSalesPersonFilter(e.target.value)} style={{ maxWidth:190 }}>
            <option value="">All sales persons</option>
            {salesPersonOptions.map(sp=><option key={sp} value={sp}>{sp}</option>)}
          </select>
          <select value={feeTypeFilter} onChange={e=>setFeeTypeFilter(e.target.value)} style={{ maxWidth:170 }}>
            <option value="">All fee types</option>
            <option value="Professional Fee">Professional Fee</option>
            <option value="Government Fee">Government Fee</option>
          </select>
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} style={{ maxWidth:170 }}>
            <option value="">All statuses</option>
            {["Sent","Partially Paid","Paid","Overdue"].map(s=><option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          <div style={{ position:"relative", maxWidth: 260, flex:1 }}>
            <Search size={15} style={{ position:"absolute", left:12, top:9, color:"var(--ink-soft)" }} />
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search invoices"
              style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"7px 12px 7px 34px", fontSize:13, background:"var(--surface)" }} />
          </div>
          <button className="btn btn-sm" onClick={()=>exportCSV("invoices.csv",
            ["Invoice ID","Created","Customer","Sales Person","Service","Fee Type","Amount","Paid","Balance","Due","Status"],
            rows.map(inv=>{ const paid = inv.payments.reduce((a,p)=>a+p.amount,0); return [inv.id, inv.createdAt, inv.customer, inv.salesPerson||"", inv.service||"", inv.feeType||"Professional Fee", inv.amount, paid, invoiceBalance(inv), inv.dueDate, inv.status]; }))}>
            <Download size={13}/> Export
          </button>
        </div>
      </div>
      <div className="agw-card" style={{ padding: 0 }}>
        {rows.length === 0 ? <Empty icon={Receipt} text="No invoices yet." /> : (
        <table className="agw-table">
          <thead><tr><th>#</th><th>Invoice</th><th>Created</th><th>Customer</th><th>Sales person</th><th>Service</th><th>Fee type</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Due</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {pg.pageRows.map((inv, i) => {
              const paid = inv.payments.reduce((a,p)=>a+p.amount,0);
              const balance = invoiceBalance(inv);
              const isHighlighted = highlightId === inv.id;
              return (
                <tr key={inv.id} id={`inv-row-${inv.id}`}
                  style={isHighlighted ? { background:"var(--gold-tint)", boxShadow:"inset 3px 0 0 var(--gold)" } : undefined}
                  onClick={isHighlighted ? () => onHighlightHandled?.() : undefined}>
                  <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{pg.start + i + 1}</td>
                  <td className="mono">{inv.id}</td>
                  <td>
                    <EditableCreatedDate value={inv.createdAt} canEdit={canRecordPayment}
                      onSave={(createdAt) => dispatch({ type: "UPDATE_INVOICE", id: inv.id, payload: { createdAt } })} />
                  </td>
                  <td>{inv.customer}</td>
                  <td style={{fontSize:12.5}}>{inv.salesPerson || "—"}</td>
                  <td style={{fontSize:12.5}}>{inv.service || "—"}</td>
                  <td><Stamp tone={inv.feeType==="Government Fee" ? "neutral" : "success"}>{inv.feeType || "Professional Fee"}</Stamp></td>
                  <td className="mono">{money(inv.amount)}</td>
                  <td className="mono">{money(paid)}</td>
                  <td className="mono" style={{ color: balance>0 ? "var(--danger)" : "var(--success)" }}>
                    {money(balance)}
                    {inv.nextPaymentDate && <div style={{fontSize:10, color:"var(--ink-soft)", fontWeight:400}}>Next {fmtDate(inv.nextPaymentDate)}</div>}
                  </td>
                  <td className="mono" style={{fontSize:12}}>{fmtDate(inv.dueDate)}</td>
                  <td><Stamp tone={statusTone(inv.status)}>{inv.status}</Stamp></td>
                  <td style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                    {balance > 0 && canRecordPayment && <button className="btn btn-sm" onClick={()=>setPay(inv)}>Record payment</button>}
                    {paid > 0 && canRecordPayment && <button className="btn btn-sm btn-ghost" style={{color:"var(--danger)"}} onClick={()=>setRefundFor(inv)}>Issue refund</button>}
                    {inv.payments.length > 0 && <button className="btn btn-sm btn-ghost" onClick={()=>setHistory(inv)}>Payments</button>}
                    <button className="btn btn-sm btn-ghost" onClick={()=>setEmailFor(inv)}>
                      {inv.emailedToClient ? <><BadgeCheck size={13}/> Emailed</> : <><Mail size={13}/> Email</>}
                    </button>
                    <button className="btn btn-sm btn-ghost" onClick={()=>setPdfInvoice(inv)}><FileText size={13}/> PDF</button>
                    <RowActions onEdit={canRecordPayment ? ()=>setEditInvoice(inv) : null} onRemove={isAdmin ? ()=>setRemoveInvoice(inv) : null} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>)}
        <PaginationBar {...pg} />
      </div>

      {removeInvoice && <ConfirmModal title={`Remove invoice ${removeInvoice.id}?`} body={`${removeInvoice.customer} — ${money(removeInvoice.amount)}. Any recorded payments are removed with it. This can't be undone.`}
        onConfirm={()=>{ dispatch({type:"DELETE_INVOICE", id:removeInvoice.id}); setRemoveInvoice(null); }} onClose={()=>setRemoveInvoice(null)} />}

      {history && <PaymentHistoryModal invoice={history} dispatch={dispatch} onClose={()=>setHistory(null)} />}
      {emailFor && (() => {
        const balance = Math.max(0, emailFor.amount - emailFor.payments.reduce((a,p)=>a+p.amount,0));
        const tpl = emailTemplateFor(state, "invoice_email", {
          invoiceId: emailFor.id, customer: emailFor.customer, amount: money(emailFor.amount), dueDate: fmtDate(emailFor.dueDate), balance: money(balance),
        }, {
          subject: `Invoice ${emailFor.id} — Address Gateway`,
          body: `Dear ${emailFor.customer},\n\nPlease find attached invoice ${emailFor.id} for ${money(emailFor.amount)}, due ${fmtDate(emailFor.dueDate)}.\n\nBalance due: ${money(balance)}.\n\nKind regards,\nAddress Gateway Business Services`,
        });
        return (
          <EmailCustomerModal
            customerName={emailFor.customer} customerEmail={state.customers.find(c=>c.name===emailFor.customer)?.email} employees={state.employees}
            defaultSubject={tpl.subject} defaultBody={tpl.body}
            dispatch={dispatch} onClose={()=>setEmailFor(null)}
            onSend={({ccNames})=>dispatch({type:"MARK_EMAILED", entity:"invoice", id:emailFor.id, customer:emailFor.customer, cc:ccNames})}
          />
        );
      })()}

      {pay && (
        <RecordInvoicePaymentModal invoice={pay} dispatch={dispatch} onClose={()=>setPay(null)}
          onRecorded={() => {
            const jc = pay.salesOrderId ? state.jobCards.find(j=>j.salesOrderId===pay.salesOrderId) : null;
            if (jc) { onJobCardTarget?.(jc.id); setPage?.("jobs"); }
          }} />
      )}
      {refundFor && <RecordInvoicePaymentModal invoice={refundFor} dispatch={dispatch} onClose={()=>setRefundFor(null)} isRefund />}
      {editInvoice && <EditInvoiceModal invoice={editInvoice} dispatch={dispatch} onClose={()=>setEditInvoice(null)} />}
      {pdfInvoice && (() => {
        const linkedSo = pdfInvoice.salesOrderId ? state.salesOrders.find(s=>s.id===pdfInvoice.salesOrderId) : null;
        const linkedQuotation = linkedSo?.quotationId ? state.quotations.find(q=>q.id===linkedSo.quotationId) : null;
        return <InvoicePdfModal invoice={pdfInvoice} items={linkedQuotation?.items || []} role={role} onClose={()=>setPdfInvoice(null)} />;
      })()}
    </div>
  );
}

function InvoicePdfModal({ invoice: inv, items=[], role, onClose }) {
  const [downloading, setDownloading] = useState(false);
  const canDownload = isAccountsOrAdmin(role);
  const profFee = Number(inv.professionalFeeAmount ?? inv.amount);
  const govFee = Math.max(0, inv.amount - profFee);
  const isMixed = govFee > 0.005 && profFee > 0.005;
  const feeTypeLabel = isMixed ? "Professional + Government Fee" : (inv.feeType || "Professional Fee");
  const paid = inv.payments.reduce((a,p)=>a+p.amount,0);
  const balance = Math.max(0, inv.amount - paid);
  // An invoice that bills only the Professional Fee (amount == its professional fee amount, i.e.
  // not mixed) shouldn't list the quotation's Government Fee lines underneath a total that doesn't
  // include them. Falls back to every line if filtering would leave nothing to show.
  const shownItems = (() => {
    if (isMixed || (inv.feeType || "Professional Fee") !== "Professional Fee") return items;
    const proOnly = items.filter(it => !isGovFeeLine(it, inv.feeType));
    return proOnly.length ? proOnly : items;
  })();

  return (
    <Modal title={`Invoice — ${inv.id}`} sub={inv.customer} onClose={onClose} width={720}>
      <div className="doc-paper" style={{ position:"relative" }}>
        {!canDownload && <PdfWatermarkOverlay />}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:24 }}>
          <div>
            <div className="disp" style={{ fontSize:28, fontWeight:500, letterSpacing:"-.01em" }}>INVOICE</div>
            <div className="mono" style={{ fontSize:12, color:"var(--ink-soft)", marginTop:4 }}>Invoice# {inv.id}</div>
          </div>
          <div style={{ textAlign:"right" }}>
            <div style={{ display:"inline-block", textAlign:"right" }}><BrandLogo scale={1} /></div>
            <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:8, lineHeight:1.6 }}>
              Address Gateway Building<br/>D Ring Road, Doha, Qatar<br/>Call: 44434912, Email : startup@addressgateway.com<br/>www.addressgateway.com
            </div>
          </div>
        </div>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20 }}>
          <div>
            <div style={{ fontSize:12, color:"var(--ink-soft)" }}>Invoice Date :</div>
            <div style={{ fontSize:13, marginTop:2 }}>{fmtDate(inv.createdAt)}</div>
            <div style={{ fontSize:12, color:"var(--ink-soft)", marginTop:8 }}>Due Date :</div>
            <div style={{ fontSize:13, marginTop:2 }}>{fmtDate(inv.dueDate)}</div>
          </div>
          <div style={{ textAlign:"right" }}>
            <div style={{ fontSize:12, color:"var(--ink-soft)" }}>Bill To</div>
            <div style={{ fontSize:13.5, fontWeight:500, marginTop:2 }}>{inv.customer}</div>
          </div>
        </div>
        {inv.salesOrderId && <div style={{ fontSize:12.5, marginBottom:8 }}><span style={{color:"var(--ink-soft)"}}>Sales Order Ref :</span> {inv.salesOrderId}</div>}
        {inv.subscriptionId && <div style={{ fontSize:12.5, marginBottom:8 }}><span style={{color:"var(--ink-soft)"}}>Subscription Ref :</span> {inv.subscriptionId}</div>}
        <div style={{ fontSize:12.5, marginBottom:20 }}><span style={{color:"var(--ink-soft)"}}>Fee Type :</span> {feeTypeLabel}</div>

        {shownItems.length > 0 && (
          <table className="agw-table" style={{ marginBottom: 12 }}>
            <thead><tr><th>Category</th><th>Item & description</th><th>Qty</th><th>Rate</th><th>Disc.</th><th>Amount</th></tr></thead>
            <tbody>
              {shownItems.map((it,i)=>(
                <tr key={i}>
                  <td style={{fontSize:11.5, color:"var(--ink-soft)"}}>{it.category || "—"}</td>
                  <td>{it.description || it.service}<NoteLines note={it.note} style={{fontSize:11, color:"var(--ink-soft)"}} bullet={!isGovFeeLine(it, inv.feeType)} /></td>
                  <td>{it.qty}</td><td className="mono">{money(it.price)}</td>
                  <td>{it.discountPct||0}%</td><td className="mono">{money(it.qty*it.price*(1-(it.discountPct||0)/100))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:12 }}>
          <table style={{ fontSize:13 }}>
            <tbody>
              {isMixed && <>
                <tr><td style={{ padding:"4px 16px 4px 0", color:"var(--ink-soft)" }}>Professional Fee Amount</td><td className="mono" style={{ padding:"4px 0", textAlign:"right" }}>{money(profFee)}</td></tr>
                <tr><td style={{ padding:"4px 16px 4px 0", color:"var(--ink-soft)" }}>Government Fee Amount</td><td className="mono" style={{ padding:"4px 0", textAlign:"right" }}>{money(govFee)}</td></tr>
              </>}
              <tr><td style={{ padding:"4px 16px 4px 0", color:"var(--ink-soft)" }}>Amount</td><td className="mono" style={{ padding:"4px 0", textAlign:"right" }}>{money(inv.amount)}</td></tr>
              <tr><td style={{ padding:"4px 16px 4px 0", color:"var(--ink-soft)" }}>Paid</td><td className="mono" style={{ padding:"4px 0", textAlign:"right" }}>{money(paid)}</td></tr>
              <tr style={{ background:"var(--page)" }}><td style={{ padding:"7px 16px 7px 0", fontWeight:600 }}>Balance Due</td><td className="mono" style={{ padding:"7px 0", textAlign:"right", fontWeight:600 }}>{money(balance)}</td></tr>
            </tbody>
          </table>
        </div>
        {isMixed && <div style={{ fontSize:10.5, color:"var(--ink-soft)", marginBottom:16 }}>The Government Fee portion is a pass-through charge — excluded from Address Gateway's business volume and incentive calculations.</div>}
        <div style={{ borderTop:"1px solid var(--hair)", paddingTop:10, fontSize:12.5, marginBottom: inv.payments.length ? 20 : 0 }}>
          <span style={{color:"var(--ink-soft)"}}>Status :</span> {inv.status}
        </div>

        {inv.payments.length > 0 && (
          <div>
            <div className="disp" style={{ fontSize:13, fontWeight:500, marginBottom:8 }}>Payment History</div>
            <table className="agw-table">
              <thead><tr><th>Date</th><th>Amount</th><th>Mode</th></tr></thead>
              <tbody>
                {inv.payments.map(p=>(
                  <tr key={p.id}><td style={{fontSize:12}}>{fmtDate(p.date)}</td><td className="mono">{money(p.amount)}</td><td>{p.mode}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {canDownload ? (
        <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 14 }}>
          <button className="btn btn-sm" disabled={downloading} onClick={async ()=>{
            setDownloading(true);
            try {
              const blob = await api.invoices.downloadPdf(inv.id);
              downloadBlob(`Invoice-${inv.id}.pdf`, blob);
            } finally {
              setDownloading(false);
            }
          }}><Download size={13}/> {downloading ? "Generating…" : "Download PDF"}</button>
        </div>
      ) : (
        <div className="side-note" style={{marginTop:14}}>Internal viewing only — this document isn't available for download on your account.</div>
      )}
    </Modal>
  );
}

// Correcting an invoice's own details after the fact (due date, service label, fee type, amount,
// or Professional Fee amount) — previously only its created date (backdating) could be changed at
// all. Editing the amount recalculates status against whatever's already been paid, same as
// recording/removing a payment — see PATCH /invoices/:id.
function EditInvoiceModal({ invoice, dispatch, onClose }) {
  const [dueDate, setDueDate] = useState((invoice.dueDate || "").slice(0, 10));
  const [service, setService] = useState(invoice.service || "");
  const [feeType, setFeeType] = useState(invoice.feeType || "Professional Fee");
  const [amount, setAmount] = useState(invoice.amount);
  const [professionalFeeAmount, setProfessionalFeeAmount] = useState(invoice.professionalFeeAmount);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setError("");
    setSaving(true);
    try {
      await dispatch({ type: "UPDATE_INVOICE", id: invoice.id, payload: {
        dueDate: dueDate || null, service: service.trim(), feeType,
        amount: Number(amount) || 0, professionalFeeAmount: Number(professionalFeeAmount) || 0,
      } });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Edit invoice — ${invoice.id}`} sub={invoice.customer} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Due date</label><input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} /></div>
        <div className="field"><label>Fee type</label>
          <select value={feeType} onChange={e=>setFeeType(e.target.value)}>
            <option>Professional Fee</option><option>Government Fee</option>
          </select>
        </div>
      </div>
      <div className="field"><label>Service</label><input value={service} onChange={e=>setService(e.target.value)} /></div>
      <div className="row2">
        <div className="field"><label>Amount (QAR)</label><input type="number" value={amount} onChange={e=>setAmount(e.target.value === "" ? "" : Number(e.target.value))} /></div>
        <div className="field"><label>Professional Fee amount (QAR)</label><input type="number" value={professionalFeeAmount} onChange={e=>setProfessionalFeeAmount(e.target.value === "" ? "" : Number(e.target.value))} /></div>
      </div>
      <div className="side-note">The Government Fee portion is Amount minus Professional Fee amount — set them so the difference matches the actual pass-through charge.</div>
      {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)" }}>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving || amount === ""} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
      </div>
    </Modal>
  );
}

// Shared by the Invoices page and a customer's own SOA (CustomerDashboard) — recording a payment
// works identically from either place. A Mixed (Professional + Government Fee) invoice
// additionally asks how this one payment splits between the two; a pure invoice of either kind
// skips that entirely (the backend resolves it on its own — see resolveFeeSplit). The optional
// "next payment due" reminder can be set in the same step, so following up doesn't need a
// separate trip back here later.
// Also doubles as "Issue refund" (isRefund=true) — money going back to the client (job cancelled,
// overpaid, discount applied after the fact, ...). Stored as the exact same kind of row but with a
// negative amount, so every balance/collected figure across the app nets it out automatically
// without needing its own separate accounting. A reason is required, same spirit as a payment
// correction always needing one.
function RecordInvoicePaymentModal({ invoice, dispatch, onClose, onRecorded, isRefund = false }) {
  const balance = invoiceBalance(invoice);
  const mixed = isMixedFeeInvoice(invoice);
  const [amount, setAmount] = useState(isRefund ? "" : balance);
  const [mode, setMode] = useState("Bank Transfer");
  const [paidAt, setPaidAt] = useState(daysFromNow(0));
  const [pfAmount, setPfAmount] = useState(mixed || isRefund ? 0 : balance);
  const [gfAmount, setGfAmount] = useState(0);
  const [reason, setReason] = useState("");
  const [addNextPayment, setAddNextPayment] = useState(false);
  const [nextPaymentAmount, setNextPaymentAmount] = useState("");
  const [nextPaymentDate, setNextPaymentDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const splitOk = !mixed || Math.abs((Number(pfAmount) || 0) + (Number(gfAmount) || 0) - (Number(amount) || 0)) < 0.01;

  const save = async () => {
    setError("");
    setBusy(true);
    try {
      const payload = { amount: Number(amount) || 0, mode, paidAt };
      if (mixed) { payload.pfAmount = Number(pfAmount) || 0; payload.gfAmount = Number(gfAmount) || 0; }
      if (isRefund) { payload.isRefund = true; payload.reason = reason.trim(); }
      if (addNextPayment) { payload.nextPaymentAmount = nextPaymentAmount === "" ? null : Number(nextPaymentAmount); payload.nextPaymentDate = nextPaymentDate || null; }
      const result = await dispatch({ type: "RECORD_PAYMENT", invoiceId: invoice.id, payload });
      onRecorded?.(result);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Couldn't ${isRefund ? "issue this refund" : "record this payment"} — please try again.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`${isRefund ? "Issue refund" : "Record payment"} — ${invoice.id}`} sub={invoice.customer} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Amount (QAR)</label><input type="number" value={amount} onChange={e=>setAmount(e.target.value === "" ? "" : Number(e.target.value))} /></div>
        <div className="field"><label>Mode</label>
          <select value={mode} onChange={e=>setMode(e.target.value)}>
            {["Bank Transfer","Cash","Cheque","Card"].map(m=><option key={m}>{m}</option>)}
          </select>
        </div>
      </div>
      <div className="field"><label>{isRefund ? "Refund date" : "Payment date"}</label><input type="date" max={daysFromNow(0)} value={paidAt} onChange={e=>setPaidAt(e.target.value)} /></div>

      {mixed && (
        <div className="field">
          <label>Split between Professional Fee and Government Fee</label>
          <div className="row2" style={{marginBottom:0}}>
            <div>
              <label style={{fontSize:11, color:"var(--ink-soft)", fontWeight:400}}>Professional Fee</label>
              <input type="number" value={pfAmount} onChange={e=>setPfAmount(e.target.value === "" ? "" : Number(e.target.value))} />
            </div>
            <div>
              <label style={{fontSize:11, color:"var(--ink-soft)", fontWeight:400}}>Government Fee</label>
              <input type="number" value={gfAmount} onChange={e=>setGfAmount(e.target.value === "" ? "" : Number(e.target.value))} />
            </div>
          </div>
          {!splitOk && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:8 }}>Professional Fee + Government Fee must add up to the {isRefund ? "refund" : "payment"} amount.</div>}
        </div>
      )}

      {isRefund ? (
        <div className="field">
          <label>Reason for refund (required)</label>
          <textarea rows={2} value={reason} onChange={e=>setReason(e.target.value)} placeholder="e.g. Job cancelled before work started — full refund issued" />
        </div>
      ) : (
        addNextPayment ? (
          <div className="field">
            <label>Next payment due</label>
            <div className="row2" style={{marginBottom:0}}>
              <input type="number" placeholder="Amount (QAR)" value={nextPaymentAmount} onChange={e=>setNextPaymentAmount(e.target.value)} />
              <input type="date" value={nextPaymentDate} onChange={e=>setNextPaymentDate(e.target.value)} />
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-sm btn-ghost" style={{marginBottom:12}} onClick={()=>setAddNextPayment(true)}><Plus size={13}/> Add a next payment reminder</button>
        )
      )}

      {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)" }}>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!paidAt || busy || !splitOk || !amount || (isRefund && !reason.trim())} onClick={save}>
          {busy ? (isRefund ? "Issuing…" : "Recording…") : (isRefund ? "Issue refund" : "Record payment")}
        </button>
      </div>
    </Modal>
  );
}

function PaymentHistoryModal({ invoice: inv, dispatch, onClose }) {
  const [removePmt, setRemovePmt] = useState(null);
  const [editPmt, setEditPmt] = useState(null);
  const mixed = isMixedFeeInvoice(inv);
  return (
    <Modal title={`Payment history — ${inv.id}`} sub={inv.customer} onClose={onClose}>
      {inv.payments.length === 0 ? <div className="side-note">No payments recorded yet.</div> : (
        <table className="agw-table">
          <thead><tr><th>Date</th><th>Amount</th><th>Mode</th><th>Recorded by</th><th></th></tr></thead>
          <tbody>
            {inv.payments.map(p => {
              const isRefund = p.amount < 0;
              // A refund's correctionNote holds its reason (set once, at creation) — only a
              // genuine edit afterward stamps updatedAt, so only then does this read as a
              // correction on top of that refund rather than the refund's own original reason.
              const isCorrection = p.correctionNote && p.updatedAt;
              return (
              <tr key={p.id}>
                <td>
                  <span className="mono" style={{fontSize:12}}>{fmtDate(p.date)}</span>
                  {isRefund && <div style={{marginTop:2}}><Stamp tone="danger">Refund</Stamp></div>}
                  {p.correctionNote && (
                    <div style={{fontSize:11, color:"var(--ink-soft)", marginTop:2}}>
                      {isCorrection ? `Corrected ${fmtDate(p.updatedAt)}: ${p.correctionNote}` : `Reason: ${p.correctionNote}`}
                    </div>
                  )}
                </td>
                <td className="mono" style={isRefund ? { color:"var(--danger)" } : undefined}>
                  {money(p.amount)}
                  {mixed && p.pfAmount != null && (
                    <div style={{fontSize:10.5, color:"var(--ink-soft)", fontWeight:400, marginTop:2}}>PF {money(p.pfAmount)} · GF {money(p.gfAmount || 0)}</div>
                  )}
                </td>
                <td>{p.mode}</td>
                <td>{p.by}</td>
                <td><RowActions onEdit={()=>setEditPmt(p)} onRemove={()=>setRemovePmt(p)} /></td>
              </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {removePmt && <ConfirmModal title="Remove this payment?" body={`${money(removePmt.amount)} via ${removePmt.mode} on ${fmtDate(removePmt.date)}. The invoice balance will be recalculated.`}
        onConfirm={()=>{ dispatch({type:"REMOVE_PAYMENT", invoiceId:inv.id, paymentId:removePmt.id}); onClose(); }} onClose={()=>setRemovePmt(null)} />}
      {editPmt && <EditInvoicePaymentModal invoice={inv} payment={editPmt} dispatch={dispatch} onClose={()=>setEditPmt(null)} />}
    </Modal>
  );
}

// Correcting a payment already on record (wrong amount/mode/date typed in) — a comment explaining
// why is required every time, so there's always a reason logged for a payment changing after the
// fact (not just a silent number swap), matching src/routes/invoices.routes.js's own enforcement.
function EditInvoicePaymentModal({ invoice: inv, payment: p, dispatch, onClose }) {
  const mixed = isMixedFeeInvoice(inv);
  const [amount, setAmount] = useState(p.amount);
  const [mode, setMode] = useState(p.mode || "Bank Transfer");
  const [paidAt, setPaidAt] = useState((p.date || "").slice(0, 10));
  const [pfAmount, setPfAmount] = useState(p.pfAmount != null ? p.pfAmount : p.amount);
  const [gfAmount, setGfAmount] = useState(p.gfAmount != null ? p.gfAmount : 0);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const splitOk = !mixed || Math.abs((Number(pfAmount) || 0) + (Number(gfAmount) || 0) - (Number(amount) || 0)) < 0.01;

  const save = async () => {
    setError("");
    setSaving(true);
    try {
      const payload = { amount: Number(amount) || 0, mode, paidAt, note: note.trim() };
      if (mixed) { payload.pfAmount = Number(pfAmount) || 0; payload.gfAmount = Number(gfAmount) || 0; }
      await dispatch({ type:"EDIT_PAYMENT", invoiceId: inv.id, paymentId: p.id, payload });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save this correction — please try again.");
    } finally { setSaving(false); }
  };

  return (
    <Modal title={`Edit payment — ${p.id}`} sub={inv.customer} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Amount (QAR)</label><input type="number" value={amount} onChange={e=>setAmount(e.target.value === "" ? "" : Number(e.target.value))} /></div>
        <div className="field"><label>Mode</label>
          <select value={mode} onChange={e=>setMode(e.target.value)}>
            {["Bank Transfer","Cash","Cheque","Card"].map(m=><option key={m}>{m}</option>)}
          </select>
        </div>
      </div>
      <div className="field"><label>Payment date</label><input type="date" max={daysFromNow(0)} value={paidAt} onChange={e=>setPaidAt(e.target.value)} /></div>
      {mixed && (
        <div className="field">
          <label>Split between Professional Fee and Government Fee</label>
          <div className="row2" style={{marginBottom:0}}>
            <div>
              <label style={{fontSize:11, color:"var(--ink-soft)", fontWeight:400}}>Professional Fee</label>
              <input type="number" value={pfAmount} onChange={e=>setPfAmount(e.target.value === "" ? "" : Number(e.target.value))} />
            </div>
            <div>
              <label style={{fontSize:11, color:"var(--ink-soft)", fontWeight:400}}>Government Fee</label>
              <input type="number" value={gfAmount} onChange={e=>setGfAmount(e.target.value === "" ? "" : Number(e.target.value))} />
            </div>
          </div>
          {!splitOk && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:8 }}>Professional Fee + Government Fee must add up to the payment amount.</div>}
        </div>
      )}
      <div className="field">
        <label>Reason for correction (required)</label>
        <textarea rows={2} value={note} onChange={e=>setNote(e.target.value)} placeholder="e.g. Amount was entered wrong — corrected from 1,000 to 1,500 per bank statement" />
      </div>
      {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)" }}>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!note.trim() || !paidAt || saving || !splitOk} onClick={save}>{saving ? "Saving…" : "Save correction"}</button>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* COMPANY FINANCE (cheques both directions, company software subscriptions) */
/* ---------------------------------------------------------------------- */

// Same day-math as docState above, worded for a money-due date rather than a document expiry.
function dueState(dateStr) {
  const days = Math.ceil((new Date(dateStr) - new Date()) / 86400000);
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, cls: "stamp-danger" };
  if (days === 0) return { label: "Due today", cls: "stamp-danger" };
  if (days <= 7) return { label: `Due in ${days}d`, cls: "stamp-warning" };
  return { label: "Upcoming", cls: "stamp-success" };
}

function CompanyFinancePage({ state, dispatch, glassTheme }) {
  const [tab, setTab] = useState("cheques");
  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div className="tabbar" style={{ marginBottom: 14 }}>
        <button className={`tab ${tab==="cheques"?"active":""}`} onClick={()=>setTab("cheques")}>Cheques</button>
        <button className={`tab ${tab==="software"?"active":""}`} onClick={()=>setTab("software")}>Software Subscriptions</button>
      </div>
      {tab === "cheques" && <ChequesTab state={state} dispatch={dispatch} />}
      {tab === "software" && <SoftwareSubscriptionsTab state={state} dispatch={dispatch} />}
    </div>
  );
}

// Reference-only — the actual bank details customers see per quotation/invoice come from the
// bank field on the document itself (defaulting to DEFAULT_BANK above), not from here. This page
// just gives staff a single place to look up and copy any of the company's account details
// without having to dig through an old email or a quotation PDF.
function BankDetailRow({ label, value, copy }) {
  if (!value) return null;
  return (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"7px 0", borderBottom:"1px solid var(--hair)" }}>
      <span style={{ fontSize:12.5, color:"var(--ink-soft)" }}>{label}</span>
      <span style={{ display:"flex", alignItems:"center", gap:4 }}>
        <span className="mono" style={{ fontSize:13 }}>{value}</span>
        {copy && <CopyButton value={value} />}
      </span>
    </div>
  );
}
// Copies every row's label/value as one plain-text block — for pasting the whole account
// straight into an email or payment instruction instead of copying field by field.
function CopyAllButton({ text }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="btn btn-sm" onClick={()=>{ navigator.clipboard.writeText(text).then(()=>{ setCopied(true); setTimeout(()=>setCopied(false), 1500); }); }}>
      {copied ? <Check size={13} style={{color:"var(--success)"}}/> : <Copy size={13}/>} {copied ? "Copied!" : "Copy all"}
    </button>
  );
}
function BankAccountCard({ title, sub, rows }) {
  const fullText = rows.map(r => `${r.label}: ${r.value}`).join("\n");
  return (
    <div className="agw-card">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:8 }}>
        <div>
          <strong style={{ fontSize:14 }}>{title}</strong>
          <p className="modal-sub" style={{ marginTop:2 }}>{sub}</p>
        </div>
        <CopyAllButton text={fullText} />
      </div>
      <div style={{ marginTop:8 }}>
        {rows.map(r => <BankDetailRow key={r.label} label={r.label} value={r.value} copy={r.copy} />)}
      </div>
    </div>
  );
}
function BankAccountDetailsPage({ glassTheme } = {}) {
  return (
    <div className={`agw-grid ${glassTheme ? "theme-glass-page" : ""}`} style={{ gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))" }}>
      <BankAccountCard title="Main Customer Payment Account" sub="Default account for customer payments." rows={[
        { label:"Account Name", value:"ADDRESS GATEWAY BUSINESS SERVICES" },
        { label:"Account Number", value:"021513170010010010000", copy:true },
        { label:"IBAN", value:"QA82DOHB021513170010010010000", copy:true },
        { label:"Swift Code", value:"DOHBQAQA", copy:true },
        { label:"Fawran Alias Type", value:"CR Number" },
        { label:"Alias ID", value:"CR-209532", copy:true },
        { label:"Branch", value:"C Ring Road, Doha, Qatar" },
      ]} />

      <BankAccountCard title="Credit Card Account" sub="For Government Payment customers — should transfer here." rows={[
        { label:"Account", value:"Address Gateway Amex Card IBAN For Fawran" },
        { label:"To Alias ID", value:"QA52BBME000000000500010681060", copy:true },
        { label:"To Beneficiary", value:"AMEX MIDDLE EAST B S C CLOSED" },
      ]} />

      <BankAccountCard title="Secondary — CBQ Account" sub="Only for special purpose." rows={[
        { label:"Account Name", value:"ADDRESS GATEWAY BUSINESS SERVICES" },
        { label:"Account Number", value:"4680-21670035-001", copy:true },
        { label:"IBAN", value:"QA14CBQA000000468021670035001", copy:true },
        { label:"Company Fawran — Establishment Card", value:"ER-17274261", copy:true },
        { label:"Bank", value:"Commercial Bank, Doha, Qatar" },
      ]} />
    </div>
  );
}

// Local-date parse (not new Date(isoString), which reads as UTC and can roll a day-1 month back
// a day early in timezones behind UTC) — every "month" column in Tenant Management goes through
// this.
const tenantMonthLabel = (m) => {
  const [y, mo] = m.split("-");
  return new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
};

function TenantManagementPage({ state, dispatch, role, glassTheme }) {
  const isAdmin = ADMIN_LIKE.includes(role);
  const [showNew, setShowNew] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [removeTenant, setRemoveTenant] = useState(null);
  const tenants = state.tenants;
  const pg = usePagination(tenants);
  const balanceOf = (t) => t.payments.reduce((a, p) => a + p.amountDue, 0) - t.payments.reduce((a, p) => a + p.amountPaid, 0);
  const open = openId ? tenants.find(t => t.id === openId) : null;

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:14 }}>
        <button className="btn btn-primary" onClick={()=>setShowNew(true)}><Plus size={15}/> Add room / tenant</button>
      </div>
      <div>
        {tenants.length === 0 ? <div className="agw-card"><Empty icon={Building2} text="No rooms added yet." /></div> : (
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {pg.pageRows.map((t, i) => {
              const balance = balanceOf(t);
              return (
                <div key={t.id} className="agw-card row-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap", cursor:"pointer" }}
                  onClick={()=>setOpenId(t.id)}>
                  <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
                  <div style={{ flex:"1 1 160px", minWidth:0, fontSize:13.5, fontWeight:500 }}>{t.room}</div>
                  <div style={{ flex:"1 1 180px", minWidth:0 }}>
                    <div style={{ fontSize:13.5 }}>{t.tenantName}</div>
                    <div className="mono" style={{ fontSize:11, color:"var(--ink-soft)" }}>{t.id}</div>
                  </div>
                  <span className="mono" style={{ fontSize:13 }}>{money(t.monthlyRent)}</span>
                  <Stamp tone={t.status==="Vacated" ? "neutral" : "success"}>{t.status}</Stamp>
                  <span className="mono" style={{ fontSize:13, color: balance > 0 ? "var(--danger)" : "var(--success)" }}>{money(balance)}</span>
                  {isAdmin && <span style={{ marginLeft:"auto" }} onClick={e=>e.stopPropagation()}><RowActions onRemove={()=>setRemoveTenant(t)} /></span>}
                </div>
              );
            })}
          </div>
        )}
        <PaginationBar {...pg} />
      </div>
      {showNew && <NewTenantModal dispatch={dispatch} onClose={()=>setShowNew(false)} />}
      {open && <TenantDetailModal tenant={open} dispatch={dispatch} isAdmin={isAdmin} onClose={()=>setOpenId(null)} />}
      {removeTenant && <ConfirmModal title={`Remove ${removeTenant.room}?`} body={`This deletes ${removeTenant.tenantName}'s tenancy and its entire payment history. This can't be undone.`}
        onConfirm={()=>dispatch({type:"DELETE_TENANT", id:removeTenant.id})} onClose={()=>setRemoveTenant(null)} />}
    </div>
  );
}

function NewTenantModal({ dispatch, onClose }) {
  const [form, setForm] = useState({ room:"", tenantName:"", contact:"", phone:"", monthlyRent:"", startDate: daysFromNow(0), notes:"" });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const save = async () => {
    setSaving(true); setSaveError("");
    try {
      await dispatch({ type:"ADD_TENANT", payload: { ...form, monthlyRent: Number(form.monthlyRent) || 0 } });
      onClose();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally { setSaving(false); }
  };
  return (
    <Modal title="Add room / tenant" onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Room</label><input value={form.room} onChange={e=>setForm({...form,room:e.target.value})} placeholder="e.g. Room 101" autoFocus /></div>
        <div className="field"><label>Tenant name</label><input value={form.tenantName} onChange={e=>setForm({...form,tenantName:e.target.value})} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Contact person (optional)</label><input value={form.contact} onChange={e=>setForm({...form,contact:e.target.value})} /></div>
        <div className="field"><label>Phone (optional)</label><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Monthly rent (QAR)</label><input type="number" min="0" value={form.monthlyRent} onChange={e=>setForm({...form,monthlyRent:e.target.value})} /></div>
        <div className="field"><label>Start date</label><input type="date" value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})} /></div>
      </div>
      <div className="field"><label>Notes (optional)</label><textarea rows={2} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} /></div>
      {saveError && <div className="side-note" style={{color:"var(--danger)"}}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:16}}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving || !form.room.trim() || !form.tenantName.trim() || !form.startDate} onClick={save}>{saving ? "Saving…" : "Add"}</button>
      </div>
    </Modal>
  );
}

const CANDIDATE_STATUSES = ["Interview Scheduled", "Shortlisted", "Rejected", "Hired"];

// Recruitment — a simple candidate list with a per-row status dropdown (not Kanban), per what was
// actually asked for. Modeled on TenantManagementPage/NewTenantModal above.
function RecruitmentPage({ state, dispatch }) {
  const [showNew, setShowNew] = useState(false);
  const [editCandidate, setEditCandidate] = useState(null);
  const [removeCandidate, setRemoveCandidate] = useState(null);
  const candidates = state.candidates;
  const pg = usePagination(candidates);

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:14 }}>
        <button className="btn btn-primary" onClick={()=>setShowNew(true)}><Plus size={15}/> Add candidate</button>
      </div>
      <div>
        {candidates.length === 0 ? <div className="agw-card"><Empty icon={UserSearch} text="No candidates added yet." /></div> : (
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {pg.pageRows.map((c, i) => (
              <div key={c.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
                <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
                <div style={{ flex:"1 1 160px", minWidth:0, fontSize:13.5, fontWeight:500 }}>{c.name}</div>
                <div style={{ flex:"1 1 220px", minWidth:0, fontSize:12, color:"var(--ink-soft)" }}>
                  {[c.position, c.mobile, c.email].filter(Boolean).join(" · ") || "—"}
                </div>
                <select value={c.status} onChange={e=>dispatch({type:"UPDATE_CANDIDATE_STATUS", id:c.id, status:e.target.value})}
                  style={{ fontSize:12, border:"1px solid var(--hair)", borderRadius:20, padding:"4px 8px", background:"var(--page)" }}>
                  {CANDIDATE_STATUSES.map(s=><option key={s}>{s}</option>)}
                </select>
                <span style={{ marginLeft:"auto" }}><RowActions onEdit={()=>setEditCandidate(c)} onRemove={()=>setRemoveCandidate(c)} /></span>
              </div>
            ))}
          </div>
        )}
        <PaginationBar {...pg} />
      </div>
      {showNew && <CandidateModal dispatch={dispatch} onClose={()=>setShowNew(false)} />}
      {editCandidate && <CandidateModal dispatch={dispatch} candidate={editCandidate} onClose={()=>setEditCandidate(null)} />}
      {removeCandidate && <ConfirmModal title={`Remove ${removeCandidate.name}?`} body="This permanently deletes this candidate's record. This can't be undone."
        onConfirm={()=>dispatch({type:"DELETE_CANDIDATE", id:removeCandidate.id})} onClose={()=>setRemoveCandidate(null)} />}
    </div>
  );
}

function CandidateModal({ dispatch, candidate, onClose }) {
  const isEdit = !!candidate;
  const [form, setForm] = useState(candidate ? { name:candidate.name, position:candidate.position||"", mobile:candidate.mobile||"", email:candidate.email||"" } : { name:"", position:"", mobile:"", email:"" });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const save = async () => {
    setSaving(true); setSaveError("");
    try {
      if (isEdit) await dispatch({ type:"UPDATE_CANDIDATE", id:candidate.id, payload: form });
      else await dispatch({ type:"ADD_CANDIDATE", payload: form });
      onClose();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally { setSaving(false); }
  };
  return (
    <Modal title={isEdit ? "Edit candidate" : "Add candidate"} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} autoFocus /></div>
        <div className="field"><label>Position</label><input value={form.position} onChange={e=>setForm({...form,position:e.target.value})} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Mobile</label><input value={form.mobile} onChange={e=>setForm({...form,mobile:e.target.value})} /></div>
        <div className="field"><label>Email</label><input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} /></div>
      </div>
      {saveError && <div className="side-note" style={{color:"var(--danger)"}}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:16}}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving || !form.name.trim()} onClick={save}>{saving ? "Saving…" : isEdit ? "Save" : "Add"}</button>
      </div>
    </Modal>
  );
}

function TenantDetailModal({ tenant: t, dispatch, isAdmin, onClose }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ room:t.room, tenantName:t.tenantName, contact:t.contact||"", phone:t.phone||"", monthlyRent:t.monthlyRent, status:t.status, notes:t.notes||"" });
  const [payFor, setPayFor] = useState(null);
  const [addingMonth, setAddingMonth] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const confirm = useConfirm();
  // Already ORDER BY month DESC from the API — no need to re-sort here.
  const totalDue = t.payments.reduce((a,p)=>a+p.amountDue,0);
  const totalPaid = t.payments.reduce((a,p)=>a+p.amountPaid,0);

  const saveEdit = () => { dispatch({ type:"UPDATE_TENANT", id:t.id, payload:{...form, monthlyRent:Number(form.monthlyRent)||0} }); setEditing(false); };

  const statusOf = (p) => (p.amountDue > 0 && p.amountPaid >= p.amountDue) ? "Paid" : p.amountPaid > 0 ? "Partial" : "Pending";
  const statusTone = { Paid:"success", Partial:"warning", Pending:"neutral" };

  // A month is only removable before any payment is recorded against it — otherwise a paid
  // month's record could disappear by accident (correct the amount instead). A month inside the
  // tenant's normal start_date-through-today range also gets re-created by the server's own
  // backfill the next time this tenant is opened, so the warning only fires for those.
  const removeMonth = async (p) => {
    const now = new Date();
    const currentMonthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    const withinAutoRange = p.month <= currentMonthStart;
    if (!(await confirm({
      title: `Remove ${tenantMonthLabel(p.month)}?`,
      body: withinAutoRange
        ? "This falls within the tenant's normal lease period, so it will be added back automatically the next time this tenant is opened — removing it now won't permanently drop a current or past month."
        : "This permanently removes the month from the ledger. You can add it back later if needed.",
      confirmLabel: "Remove",
    }))) return;
    dispatch({ type:"DELETE_TENANT_PAYMENT_MONTH", tenantId:t.id, paymentId:p.id });
  };

  return (
    <Modal title={`${t.room} — ${t.tenantName}`} sub={`ID: ${t.id}`} onClose={onClose} width={880}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14, flexWrap:"wrap", gap:8 }}>
        <div style={{display:"flex", gap:20, flexWrap:"wrap"}}>
          <div><div className="kpi-label">Monthly rent</div><div style={{fontSize:16,fontWeight:600}}>{money(t.monthlyRent)}</div></div>
          <div><div className="kpi-label">Total due</div><div style={{fontSize:16,fontWeight:600}}>{money(totalDue)}</div></div>
          <div><div className="kpi-label">Total paid</div><div style={{fontSize:16,fontWeight:600,color:"var(--success)"}}>{money(totalPaid)}</div></div>
          <div><div className="kpi-label">Balance</div><div style={{fontSize:16,fontWeight:600,color: totalDue-totalPaid>0?"var(--danger)":"var(--success)"}}>{money(totalDue-totalPaid)}</div></div>
        </div>
        <div style={{display:"flex", gap:8, flexShrink:0}}>
          {isAdmin && <button className="btn btn-sm" onClick={()=>setEditing(true)}><Pencil size={13}/> Edit</button>}
          <button className="btn btn-sm" onClick={()=>setAddingMonth(true)}><Plus size={13}/> Add month</button>
          <button className="btn btn-sm" disabled={downloading} onClick={async ()=>{
            setDownloading(true);
            try { const blob = await api.tenants.downloadStatementPdf(t.id); downloadBlob(`SOA-${t.room}.pdf`, blob); }
            finally { setDownloading(false); }
          }}><Download size={13}/> {downloading ? "Generating…" : "Download SOA"}</button>
        </div>
      </div>

      {editing && (
        <div className="agw-card" style={{marginBottom:14}}>
          <div className="row2">
            <div className="field"><label>Room</label><input value={form.room} onChange={e=>setForm({...form,room:e.target.value})} /></div>
            <div className="field"><label>Tenant name</label><input value={form.tenantName} onChange={e=>setForm({...form,tenantName:e.target.value})} /></div>
          </div>
          <div className="row2">
            <div className="field"><label>Contact</label><input value={form.contact} onChange={e=>setForm({...form,contact:e.target.value})} /></div>
            <div className="field"><label>Phone</label><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} /></div>
          </div>
          <div className="row2">
            <div className="field"><label>Monthly rent (QAR)</label><input type="number" min="0" value={form.monthlyRent} onChange={e=>setForm({...form,monthlyRent:e.target.value})} /></div>
            <div className="field"><label>Status</label>
              <select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>
                <option>Active</option><option>Vacated</option>
              </select>
            </div>
          </div>
          <div className="field"><label>Notes</label><textarea rows={2} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} /></div>
          <div style={{display:"flex",justifyContent:"flex-end",gap:8}}>
            <button className="btn btn-sm" onClick={()=>setEditing(false)}>Cancel</button>
            <button className="btn btn-sm btn-primary" onClick={saveEdit}>Save</button>
          </div>
        </div>
      )}

      {(t.contact || t.phone) && !editing && (
        <div style={{fontSize:12.5, color:"var(--ink-soft)", marginBottom:14}}>{[t.contact, t.phone].filter(Boolean).join(" · ")}</div>
      )}

      <div style={{ overflowX:"auto" }}>
      <table className="agw-table">
        <thead><tr><th>Month</th><th>Due</th><th>Paid</th><th>Balance</th><th>Status</th><th>Mode</th><th>Cheque</th><th></th></tr></thead>
        <tbody>
          {t.payments.map(p => {
            const bal = p.amountDue - p.amountPaid;
            const st = statusOf(p);
            return (
              <tr key={p.id}>
                <td style={{whiteSpace:"nowrap"}}>{tenantMonthLabel(p.month)}</td>
                <td className="mono">{money(p.amountDue)}</td>
                <td className="mono">{money(p.amountPaid)}</td>
                <td className="mono">{money(bal)}</td>
                <td><Stamp tone={statusTone[st]}>{st}</Stamp></td>
                <td>{p.mode || "—"}</td>
                <td style={{fontSize:11.5}}>
                  {p.mode === "Cheque" ? (
                    <>
                      {p.chequeNumber}{p.chequeBank ? ` · ${p.chequeBank}` : ""}
                      <div style={{marginTop:2}}><Stamp tone={p.chequeDeposited ? "success" : "warning"}>{p.chequeDeposited ? "Deposited" : "Not deposited"}</Stamp></div>
                    </>
                  ) : "—"}
                </td>
                <td style={{display:"flex", gap:4, flexWrap:"wrap"}}>
                  <button className="btn btn-sm btn-ghost" onClick={()=>setPayFor(p)}>{st==="Pending" ? "Add payment" : "Edit"}</button>
                  {p.mode === "Cheque" && !p.chequeDeposited && (
                    <>
                      <button className="btn btn-sm btn-ghost" onClick={()=>dispatch({type:"MARK_TENANT_CHEQUE_DEPOSITED", tenantId:t.id, paymentId:p.id})}>Mark deposited</button>
                      <button className="btn btn-sm btn-ghost" title="Send a deposit reminder" onClick={()=>dispatch({type:"REMIND_TENANT_CHEQUE_DEPOSIT", tenantId:t.id, paymentId:p.id})}><Bell size={12}/></button>
                    </>
                  )}
                  {p.amountPaid === 0 && (
                    <button className="btn btn-sm btn-ghost" style={{color:"var(--danger)"}} title="Remove this month" onClick={()=>removeMonth(p)}><Trash2 size={12}/></button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>

      {payFor && <RecordTenantPaymentModal tenant={t} payment={payFor} dispatch={dispatch} onClose={()=>setPayFor(null)} />}
      {addingMonth && <AddTenantMonthModal tenant={t} dispatch={dispatch} onClose={()=>setAddingMonth(false)} />}
    </Modal>
  );
}

// For adding a month ahead of the tenant's normal start_date-through-today range (most often a
// future month). Rent due defaults to the tenant's current monthly rent but can be overridden,
// e.g. for a prorated partial month.
function AddTenantMonthModal({ tenant, dispatch, onClose }) {
  const [month, setMonth] = useState("");
  const [amountDue, setAmountDue] = useState(tenant.monthlyRent);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const save = async () => {
    setSaving(true); setSaveError("");
    try {
      await dispatch({ type:"ADD_TENANT_PAYMENT_MONTH", tenantId: tenant.id, payload: { month, amountDue: Number(amountDue) || 0 } });
      onClose();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't add that month — please try again.");
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Add a month" sub={`${tenant.room} — ${tenant.tenantName}`} onClose={onClose} width={420}>
      <div className="row2">
        <div className="field"><label>Month</label><input type="month" value={month} onChange={e=>setMonth(e.target.value)} autoFocus /></div>
        <div className="field"><label>Rent due (QAR)</label><input type="number" min="0" value={amountDue} onChange={e=>setAmountDue(e.target.value)} /></div>
      </div>
      {saveError && <div className="side-note" style={{color:"var(--danger)"}}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:16}}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving || !month} onClick={save}>{saving ? "Adding…" : "Add month"}</button>
      </div>
    </Modal>
  );
}

function RecordTenantPaymentModal({ tenant, payment, dispatch, onClose }) {
  const [amountDue, setAmountDue] = useState(payment.amountDue);
  const [amountPaid, setAmountPaid] = useState(payment.amountPaid || payment.amountDue);
  const [paidAt, setPaidAt] = useState(payment.paidAt || daysFromNow(0));
  const [mode, setMode] = useState(payment.mode || "Cash");
  const [chequeNumber, setChequeNumber] = useState(payment.chequeNumber || "");
  const [chequeBank, setChequeBank] = useState(payment.chequeBank || "");
  const [chequeDate, setChequeDate] = useState(payment.chequeDate || daysFromNow(0));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await dispatch({ type:"RECORD_TENANT_PAYMENT", tenantId: tenant.id, paymentId: payment.id, payload: {
        amountDue: Number(amountDue) || 0, amountPaid: Number(amountPaid) || 0, paidAt, mode, chequeNumber, chequeBank, chequeDate,
      }});
      onClose();
    } finally { setSaving(false); }
  };

  return (
    <Modal title={`Record payment — ${tenantMonthLabel(payment.month)}`} sub={`${tenant.room} — ${tenant.tenantName}`} onClose={onClose} width={480}>
      <div className="row2">
        <div className="field"><label>Rent due (QAR)</label><input type="number" min="0" value={amountDue} onChange={e=>setAmountDue(e.target.value)} /></div>
        <div className="field"><label>Amount paid (QAR)</label><input type="number" min="0" value={amountPaid} onChange={e=>setAmountPaid(e.target.value)} autoFocus /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Paid on</label><input type="date" value={paidAt} onChange={e=>setPaidAt(e.target.value)} /></div>
        <div className="field"><label>Payment mode</label>
          <select value={mode} onChange={e=>setMode(e.target.value)}>
            <option>Cash</option><option>Cheque</option><option>Bank Transfer</option><option>Online</option>
          </select>
        </div>
      </div>
      {mode === "Cheque" && (
        <>
          <div className="row2">
            <div className="field"><label>Cheque number</label><input value={chequeNumber} onChange={e=>setChequeNumber(e.target.value)} /></div>
            <div className="field"><label>Bank</label><input value={chequeBank} onChange={e=>setChequeBank(e.target.value)} /></div>
          </div>
          <div className="field"><label>Cheque date</label><input type="date" value={chequeDate} onChange={e=>setChequeDate(e.target.value)} /></div>
        </>
      )}
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:16}}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save payment"}</button>
      </div>
    </Modal>
  );
}

function ChequesTab({ state, dispatch }) {
  const [showNew, setShowNew] = useState(false);
  const [directionFilter, setDirectionFilter] = useState("");
  const [removeCheque, setRemoveCheque] = useState(null);
  const filtered = state.cheques.filter(c => !directionFilter || c.direction === directionFilter);
  const pg = usePagination(filtered);

  const setStatus = (c, status) => dispatch({ type:"UPDATE_CHEQUE", id:c.id, payload:{ status, clearedAt: status==="Cleared" ? daysFromNow(0) : undefined } });

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:10 }}>
        <select value={directionFilter} onChange={e=>setDirectionFilter(e.target.value)} style={{ maxWidth:180 }}>
          <option value="">All directions</option>
          <option value="Incoming">Incoming</option>
          <option value="Outgoing">Outgoing</option>
        </select>
        <button className="btn btn-primary" onClick={()=>setShowNew(true)}><Plus size={15}/> New cheque</button>
      </div>
      <div>
        {filtered.length === 0 ? <div className="agw-card"><Empty icon={Landmark} text="No cheques recorded yet." /></div> : (
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {pg.pageRows.map((c, i) => {
              const due = dueState(c.depositDate);
              const resolved = ["Deposited","Cleared","Bounced","Cancelled"].includes(c.status);
              return (
                <div key={c.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
                  <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
                  <Stamp tone={c.direction==="Incoming"?"success":"info"}>{c.direction}</Stamp>
                  <div style={{ flex:"1 1 160px", minWidth:0 }}>
                    <div className="mono" style={{fontSize:13}}>{c.chequeNumber}</div>
                    <div style={{fontSize:11.5,color:"var(--ink-soft)"}}>{c.bankName || "—"}</div>
                  </div>
                  <div style={{ flex:"1 1 180px", minWidth:0 }}>
                    <div style={{fontSize:13}}>{c.partyName}</div>
                    {c.purpose ? <div style={{fontSize:11.5,color:"var(--ink-soft)"}}>{c.purpose}</div> : null}
                  </div>
                  <span className="mono" style={{fontSize:13}}>{money(c.amount)}</span>
                  <span style={{fontSize:12,color:"var(--ink-soft)",whiteSpace:"nowrap"}}>
                    {c.chequeDate ? fmtDate(c.chequeDate) : "—"} → {fmtDate(c.depositDate)}
                  </span>
                  <Stamp tone={c.status==="Cleared"?"success":c.status==="Bounced"?"danger":c.status==="Cancelled"?"neutral":c.status==="Deposited"?"info":due.cls.replace("stamp-","")}>
                    {resolved ? c.status : due.label}
                  </Stamp>
                  <span style={{ display:"flex", gap:6, flexWrap:"wrap", alignItems:"center", marginLeft:"auto" }}>
                    {!resolved && <>
                      <button className="btn btn-sm btn-ghost" onClick={()=>setStatus(c,"Deposited")}>Mark deposited</button>
                      <button className="btn btn-sm btn-ghost" onClick={()=>setStatus(c,"Cleared")}>Mark cleared</button>
                      <button className="btn btn-sm btn-ghost" style={{color:"var(--danger)"}} onClick={()=>setStatus(c,"Bounced")}>Bounced</button>
                    </>}
                    <RowActions onRemove={()=>setRemoveCheque(c)} />
                  </span>
                </div>
              );
            })}
          </div>
        )}
        <PaginationBar {...pg} />
      </div>
      {showNew && <NewChequeModal state={state} dispatch={dispatch} onClose={()=>setShowNew(false)} />}
      {removeCheque && <ConfirmModal title="Delete this cheque record?"
        body={`${removeCheque.chequeNumber} — ${money(removeCheque.amount)}. This only removes the tracking record; any invoice payment already recorded from it stays.`}
        onConfirm={()=>{ dispatch({type:"DELETE_CHEQUE", id:removeCheque.id}); setRemoveCheque(null); }} onClose={()=>setRemoveCheque(null)} />}
    </div>
  );
}

function NewChequeModal({ state, dispatch, onClose }) {
  const [direction, setDirection] = useState("Incoming");
  const [chequeNumber, setChequeNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [amount, setAmount] = useState("");
  const [partyName, setPartyName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [chequeDate, setChequeDate] = useState(daysFromNow(0));
  const [depositDate, setDepositDate] = useState(daysFromNow(0));
  const [notes, setNotes] = useState("");

  const unpaidInvoices = state.invoices.filter(i => i.status !== "Paid" && (!partyName || i.customer === partyName));

  return (
    <Modal title="New cheque" sub="Record a cheque received from a customer, or one the company is writing to a vendor." onClose={onClose} width={560}>
      <div className="field">
        <label>Direction</label>
        <div className="tabbar" style={{ marginBottom:0 }}>
          <button type="button" className={`tab ${direction==="Incoming"?"active":""}`} onClick={()=>{setDirection("Incoming"); setPurpose("");}}>Incoming (from customer)</button>
          <button type="button" className={`tab ${direction==="Outgoing"?"active":""}`} onClick={()=>{setDirection("Outgoing"); setInvoiceId("");}}>Outgoing (to vendor)</button>
        </div>
      </div>
      <div className="row2">
        <div className="field"><label>Cheque number</label><input value={chequeNumber} onChange={e=>setChequeNumber(e.target.value)} /></div>
        <div className="field"><label>Bank</label><input value={bankName} onChange={e=>setBankName(e.target.value)} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>{direction==="Incoming" ? "Customer" : "Payee / vendor"}</label>
          {direction === "Incoming" ? (
            <><input list="cheque-customer-options" value={partyName} onChange={e=>setPartyName(e.target.value)} placeholder="Type or pick a customer" />
              <datalist id="cheque-customer-options">{state.customers.map(c=><option key={c.id} value={c.name} />)}</datalist></>
          ) : (
            <input value={partyName} onChange={e=>setPartyName(e.target.value)} placeholder="Vendor name" />
          )}
        </div>
        <div className="field"><label>Amount (QAR)</label><input type="number" min="0" value={amount} onChange={e=>setAmount(e.target.value)} /></div>
      </div>
      {direction === "Incoming" ? (
        <div className="field"><label>Link to invoice (optional)</label>
          <select value={invoiceId} onChange={e=>setInvoiceId(e.target.value)}>
            <option value="">Not linked to a specific invoice</option>
            {unpaidInvoices.map(i=><option key={i.id} value={i.id}>{i.id} — {i.customer} — {money(invoiceBalance(i))} due</option>)}
          </select>
        </div>
      ) : (
        <div className="field"><label>Purpose</label><input value={purpose} onChange={e=>setPurpose(e.target.value)} placeholder="e.g. Office rent - August" /></div>
      )}
      <div className="row2">
        <div className="field"><label>Cheque date</label><input type="date" value={chequeDate} onChange={e=>setChequeDate(e.target.value)} /></div>
        <div className="field"><label>Deposit date</label><input type="date" value={depositDate} onChange={e=>setDepositDate(e.target.value)} /></div>
      </div>
      <div className="field"><label>Notes</label><input value={notes} onChange={e=>setNotes(e.target.value)} /></div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!chequeNumber.trim() || !amount || !partyName.trim() || !depositDate} onClick={()=>{
          dispatch({ type:"ADD_CHEQUE", payload:{
            direction, chequeNumber: chequeNumber.trim(), bankName: bankName.trim()||null, amount: Number(amount),
            partyName: partyName.trim(), purpose: purpose.trim()||null, invoiceId: invoiceId||null, chequeDate, depositDate, notes: notes.trim()||null,
          }});
          onClose();
        }}>Save cheque</button>
      </div>
    </Modal>
  );
}

function SoftwareSubscriptionsTab({ state, dispatch }) {
  const [showNew, setShowNew] = useState(false);
  const [editSub, setEditSub] = useState(null);
  const [removeSub, setRemoveSub] = useState(null);
  const pg = usePagination(state.companySoftwareSubscriptions);

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"flex-end", marginBottom: 14 }}>
        <button className="btn btn-primary" onClick={()=>setShowNew(true)}><Plus size={15}/> New subscription</button>
      </div>
      <div>
        {state.companySoftwareSubscriptions.length === 0 ? <div className="agw-card"><Empty icon={Landmark} text="No software subscriptions tracked yet." /></div> : (
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {pg.pageRows.map((s, i) => {
              const due = dueState(s.renewalDate);
              return (
                <div key={s.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
                  <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
                  <div style={{ flex:"1 1 180px", minWidth:0 }}>
                    <div style={{fontSize:13.5, fontWeight:500}}>{s.softwareName}</div>
                    <div style={{fontSize:11.5,color:"var(--ink-soft)"}}>{s.vendor || "—"} · {s.billingCycle}</div>
                  </div>
                  <span className="mono" style={{fontSize:13}}>{money(s.cost)}</span>
                  <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>Renews {fmtDate(s.renewalDate)}</span>
                  <Stamp tone={s.status==="Cancelled"?"neutral":due.cls.replace("stamp-","")}>{s.status==="Cancelled"?"Cancelled":due.label}</Stamp>
                  <button type="button" className="btn btn-sm btn-ghost"
                    title={s.emailNotify ? "Renewal reminder emails Admin/Accounts — click to turn off" : "Renewal reminder emails are off for this one — click to turn on"}
                    onClick={()=>dispatch({type:"UPDATE_SOFTWARE_SUBSCRIPTION", id:s.id, payload:{emailNotify: !s.emailNotify}})}>
                    {s.emailNotify ? <Bell size={14} style={{color:"var(--success)"}}/> : <BellOff size={14} style={{color:"var(--ink-soft)"}}/>}
                  </button>
                  <span style={{ marginLeft:"auto" }}><RowActions onEdit={()=>setEditSub(s)} onRemove={()=>setRemoveSub(s)} /></span>
                </div>
              );
            })}
          </div>
        )}
        <PaginationBar {...pg} />
      </div>
      {showNew && <SoftwareSubscriptionModal dispatch={dispatch} onClose={()=>setShowNew(false)} />}
      {editSub && <SoftwareSubscriptionModal subscription={editSub} dispatch={dispatch} onClose={()=>setEditSub(null)} />}
      {removeSub && <ConfirmModal title="Delete this subscription record?" body={`${removeSub.softwareName} will no longer be tracked or remind on renewal.`}
        onConfirm={()=>{ dispatch({type:"DELETE_SOFTWARE_SUBSCRIPTION", id:removeSub.id}); setRemoveSub(null); }} onClose={()=>setRemoveSub(null)} />}
    </div>
  );
}

// Doubles as both "New" (no `subscription` prop) and "Edit / renew" (pass the existing record) —
// editing renewalDate is literally how you "renew" one, since the backend resets the reminder flag.
function SoftwareSubscriptionModal({ subscription: s, dispatch, onClose }) {
  const [softwareName, setSoftwareName] = useState(s?.softwareName || "");
  const [vendor, setVendor] = useState(s?.vendor || "");
  const [cost, setCost] = useState(s?.cost ?? "");
  const [billingCycle, setBillingCycle] = useState(s?.billingCycle || "Yearly");
  const [renewalDate, setRenewalDate] = useState(s?.renewalDate || daysFromNow(30));
  const [paymentMethod, setPaymentMethod] = useState(s?.paymentMethod || "");
  const [notes, setNotes] = useState(s?.notes || "");
  const [emailNotify, setEmailNotify] = useState(s?.emailNotify !== false);

  return (
    <Modal title={s ? `Edit ${s.softwareName}` : "New software subscription"} sub={s ? "Updating the renewal date also resets its reminder." : "Track a company SaaS/tool expense and get reminded before it renews."} onClose={onClose} width={520}>
      <div className="row2">
        <div className="field"><label>Software name</label><input value={softwareName} onChange={e=>setSoftwareName(e.target.value)} /></div>
        <div className="field"><label>Vendor</label><input value={vendor} onChange={e=>setVendor(e.target.value)} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Cost (QAR)</label><input type="number" min="0" value={cost} onChange={e=>setCost(e.target.value)} /></div>
        <div className="field"><label>Billing cycle</label>
          <select value={billingCycle} onChange={e=>setBillingCycle(e.target.value)}>
            <option>Monthly</option><option>Yearly</option><option>One-time</option>
          </select>
        </div>
      </div>
      <div className="row2">
        <div className="field"><label>Renewal date</label><input type="date" value={renewalDate} onChange={e=>setRenewalDate(e.target.value)} /></div>
        <div className="field"><label>Payment method</label><input value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)} placeholder="e.g. Company card" /></div>
      </div>
      <div className="field"><label>Notes</label><input value={notes} onChange={e=>setNotes(e.target.value)} /></div>
      <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, cursor:"pointer", marginBottom:4 }}>
        <input type="checkbox" checked={emailNotify} onChange={e=>setEmailNotify(e.target.checked)} />
        Email Admin/Accounts when this renewal is due
      </label>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!softwareName.trim() || !cost || !renewalDate} onClick={()=>{
          const payload = { softwareName: softwareName.trim(), vendor: vendor.trim()||null, cost: Number(cost), billingCycle, renewalDate, paymentMethod: paymentMethod.trim()||null, notes: notes.trim()||null, emailNotify };
          if (s) dispatch({ type:"UPDATE_SOFTWARE_SUBSCRIPTION", id:s.id, payload });
          else dispatch({ type:"ADD_SOFTWARE_SUBSCRIPTION", payload });
          onClose();
        }}>{s ? "Save changes" : "Create subscription"}</button>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* JOB CARDS                                                               */
/* ---------------------------------------------------------------------- */

function JobsPage({ state, dispatch, role, userId, highlightId, onHighlightHandled, glassTheme }) {
  const [view, setView] = useState("kanban");
  const [assignFor, setAssignFor] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [detailCancelOnOpen, setDetailCancelOnOpen] = useState(false);
  // Derived (not a frozen snapshot) so toggling a checklist item — which refreshes state.jobCards
  // from the server — is reflected in the open modal immediately, instead of only after re-opening it.
  const detail = detailId ? state.jobCards.find(j => j.id === detailId) : null;
  const [draggedJobId, setDraggedJobId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [newJob, setNewJob] = useState(false);
  const [expandedCols, setExpandedCols] = useState({});
  const KANBAN_PAGE_SIZE = 5;
  const cols = ["Pending Approval","Created","Assigned","In Progress","On Hold","Completed","Cancelled"];
  const canManage = role === "ops_manager" || role === "pro_head" || role === "pro" || ADMIN_LIKE.includes(role);
  const canCreateDirect = ["sales_manager","sales_exec","ops_manager","pro_head"].includes(role) || ADMIN_LIKE.includes(role);

  const [query, setQuery] = useState("");
  const { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range } = usePeriod("all");
  const [leadByFilter, setLeadByFilter] = useState("");
  // Distinct from "Lead by" above — that's the salesperson who brought the job in, not who's
  // actually doing the operational work. A job card can have several assignees, so this filters
  // on membership rather than an exact match.
  const [assignedFilter, setAssignedFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [ageFilter, setAgeFilter] = useState("");
  const visibleByRole = role === "ops_member" ? state.jobCards.filter(j => j.assignees.includes(userId)) : state.jobCards;
  const periodFiltered = visibleByRole.filter(j => inRange(j.createdAt, range));
  const leadBySalespeople = [...new Set(periodFiltered.map(j => j.leadCreatorName).filter(Boolean))];
  const leadByFiltered = leadByFilter ? periodFiltered.filter(j => j.leadCreatorName === leadByFilter) : periodFiltered;
  const assignedPeople = [...new Set(periodFiltered.flatMap(j => j.assignees))]
    .map(id => state.employees.find(e => e.id === id)).filter(Boolean).sort((a,b) => a.name.localeCompare(b.name));
  const assignedFiltered = assignedFilter ? leadByFiltered.filter(j => j.assignees.includes(assignedFilter)) : leadByFiltered;
  const jobCategories = [...new Set(periodFiltered.map(j => j.service).filter(Boolean))].sort();
  const categoryFiltered = categoryFilter ? assignedFiltered.filter(j => j.service === categoryFilter) : assignedFiltered;
  const ageBucket = JOB_AGE_BUCKETS.find(b => b.key === ageFilter);
  const ageFiltered = ageBucket ? categoryFiltered.filter(j => ageBucket.test(daysSince(j.createdAt))) : categoryFiltered;
  const visible = ageFiltered.filter(j => [j.customer, j.id, j.service].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const pg = usePagination(visible);

  const openDetail = (j, cancelOnOpen=false) => { setDetailId(j.id); setDetailCancelOnOpen(cancelOnOpen); };

  // Kanban paginates 5-per-column, so a newly-relevant card could be hidden behind "Show more" —
  // force the flat table view instead, where the highlight logic below can always find it (subject
  // to the same known limitation as the other pipeline pages: if it's off the current table page,
  // the scroll is a no-op).
  useEffect(() => { if (highlightId) setView("table"); }, [highlightId]);
  useEffect(() => {
    if (!highlightId) return;
    const el = document.getElementById(`job-row-${highlightId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightId, view, pg.pageRows.length]);

  const handleDrop = (col) => {
    setDragOverCol(null);
    const job = visible.find(j => j.id === draggedJobId);
    setDraggedJobId(null);
    if (!job || job.status === col || !canManage) return;
    if (["Completed","Cancelled","Pending Approval"].includes(job.status)) return; // locked / awaiting approval — no drag
    if (col === "Created" || col === "Pending Approval") return; // jobs never move back to these

    if (col === "Assigned") { setAssignFor(job); return; }
    if ((col === "In Progress" || col === "On Hold") && job.assignees.length === 0) { setAssignFor(job); return; }
    if (col === "Completed") {
      const allDone = job.checklist.length > 0 && job.checklist.every(c => c.done);
      if (!allDone) { openDetail(job); return; }
      dispatch({type:"SET_JOB_STATUS", id:job.id, status:"Completed", by:"Operations"});
      return;
    }
    if (col === "Cancelled") { openDetail(job, true); return; }
    dispatch({type:"SET_JOB_STATUS", id:job.id, status:col, by:"Operations"});
  };

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
          <button className={`tab ${view==="kanban"?"active":""}`} onClick={()=>setView("kanban")}>Kanban</button>
          <button className={`tab ${view==="table"?"active":""}`} onClick={()=>setView("table")}>Table</button>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
          <PeriodFilter period={period} setPeriod={setPeriod} customFrom={customFrom} setCustomFrom={setCustomFrom} customTo={customTo} setCustomTo={setCustomTo} />
          {leadBySalespeople.length > 0 && (
            <select value={leadByFilter} onChange={e=>setLeadByFilter(e.target.value)}
              style={{ fontSize:13, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", background:"var(--surface)" }}>
              <option value="">All salespeople</option>
              {leadBySalespeople.map(name=><option key={name} value={name}>{name}</option>)}
            </select>
          )}
          {assignedPeople.length > 0 && (
            <select value={assignedFilter} onChange={e=>setAssignedFilter(e.target.value)}
              style={{ fontSize:13, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", background:"var(--surface)" }}>
              <option value="">All assignees</option>
              {assignedPeople.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          )}
          {jobCategories.length > 0 && (
            <select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}
              style={{ fontSize:13, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", background:"var(--surface)" }}>
              <option value="">All categories</option>
              {jobCategories.map(c=><option key={c} value={c}>{c}</option>)}
            </select>
          )}
          <select value={ageFilter} onChange={e=>setAgeFilter(e.target.value)}
            style={{ fontSize:13, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", background:"var(--surface)" }}>
            <option value="">Any age</option>
            {JOB_AGE_BUCKETS.map(b=><option key={b.key} value={b.key}>{b.label}</option>)}
          </select>
          <div style={{ position:"relative", maxWidth: 260 }}>
            <Search size={15} style={{ position:"absolute", left:12, top:9, color:"var(--ink-soft)" }} />
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search job cards"
              style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"7px 12px 7px 34px", fontSize:13, background:"var(--surface)" }} />
          </div>
          <button className="btn btn-sm" onClick={()=>exportCSV("job-cards.csv",
            ["Job Card","Customer","Service","Priority","Status","Target Date","Created"],
            visible.map(j=>[j.id, j.customer, j.service, j.priority, j.status, j.targetDate||"", j.createdAt]))}>
            <Download size={13}/> Export
          </button>
          {canCreateDirect && <button className="btn btn-primary" onClick={()=>setNewJob(true)}><Plus size={15}/> New job card</button>}
        </div>
      </div>

      {view === "table" && (
        <div>
          {visible.length === 0 ? <div className="agw-card"><Empty icon={ClipboardList} text="No job cards yet." /></div> : (
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {pg.pageRows.map((j, i) => {
              const isHighlighted = highlightId === j.id;
              return (
              <div key={j.id} id={`job-row-${j.id}`} className="agw-card row-card"
                style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap", cursor:"pointer",
                  ...(isHighlighted ? { background:"var(--gold-tint)", boxShadow:"inset 3px 0 0 var(--gold)" } : {}) }}
                onClick={()=>{ if (isHighlighted) onHighlightHandled?.(); openDetail(j); }}>
                <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
                <div style={{ flex:"1 1 160px", minWidth:0 }}>
                  <div className="mono" style={{ fontSize:13 }}>{j.id}</div>
                  <div style={{fontSize:11,color:"var(--ink-soft)"}}>{daysSince(j.createdAt)}d · {fmtDate(j.createdAt)}</div>
                </div>
                <div style={{ flex:"1 1 180px", minWidth:0, display:"flex", alignItems:"center", gap:6 }}>
                  <span style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }} title={j.customer}>{j.customer}</span>
                  <SubscriptionBadge sub={activeSubscriptionFor(state, j)} jobCount={jobCountForCustomer(state, j)} />
                  {isExtraJobForGrowthPartner(state, j) && <ExtraJobBadge/>}
                </div>
                <div style={{ flex:"1 1 200px", minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }} title={`${j.service}${j.description && j.description.trim().toLowerCase() !== j.service.trim().toLowerCase() ? ` — ${j.description}` : ""}`}>
                  <span style={{ display:"inline-block", width:8, height:8, borderRadius:"50%", background:jobCategoryColor(j.service, state.services), marginRight:6, border:"1px solid var(--hair)" }} />
                  {j.service}{j.description && j.description.trim().toLowerCase() !== j.service.trim().toLowerCase() && ` — ${j.description}`}
                </div>
                <span style={{fontSize:12,color:"var(--ink-soft)", whiteSpace:"nowrap"}}>{j.leadCreatorName || "—"}</span>
                <div className="avatars">
                  {j.assignees.length === 0 ? <span className="pill">Unassigned</span> :
                    j.assignees.map(a => <span className="avatar" key={a}>{state.employees.find(t=>t.id===a)?.initials}</span>)}
                </div>
                <span style={{fontSize:12.5, whiteSpace:"nowrap"}}>{j.checklist.filter(c=>c.done).length}/{j.checklist.length} checklist</span>
                <span style={{fontSize:12.5}}>{j.priority}</span>
                <span className="mono" style={{fontSize:12}}>{fmtDate(j.targetDate)}</span>
                <Stamp tone={statusTone(j.status)}>{j.status}</Stamp>
              </div>
            );})}
          </div>)}
          <PaginationBar {...pg} />
        </div>
      )}

      {view === "kanban" && (
      <div className="board">
        {cols.map(col => {
          const colJobs = visible.filter(j => j.status === col);
          const isExpanded = !!expandedCols[col];
          const shownJobs = isExpanded ? colJobs : colJobs.slice(0, KANBAN_PAGE_SIZE);
          return (
          <div className={`board-col ${dragOverCol===col ? "drag-over" : ""}`} key={col}
            onDragOver={(e)=>{ e.preventDefault(); if (dragOverCol!==col) setDragOverCol(col); }}
            onDragLeave={()=>setDragOverCol(prev => prev===col ? null : prev)}
            onDrop={(e)=>{ e.preventDefault(); handleDrop(col); }}>
            <h4>{col}<span className="pill">{colJobs.length}</span></h4>
            {shownJobs.map(j => {
              const catBg = jobCategoryColor(j.service, state.services);
              const isHi = highlightId === j.id;
              // The category tint is a fixed light pastel in both themes (by design — see
              // jobCategoryColor), so text on it can't just inherit --ink/--ink-soft: those flip to
              // near-white in dark mode and become unreadable against a light card background.
              // Pinning both vars locally fixes descendants that explicitly read var(--ink-soft)
              // (the id/date lines) but NOT the title — .job-card sets no color of its own, so h5
              // just inherits the already-computed (dark-mode) color from way up the tree; setting
              // the custom property here doesn't retroactively re-resolve it. The explicit `color`
              // below forces that re-read at the card's own scope (same fix as the modal one).
              const cardStyle = isHi
                ? { cursor:"pointer", background:"var(--gold-tint)", boxShadow:"inset 3px 0 0 var(--gold)" }
                : { cursor:"pointer", background: catBg, ...(catBg ? { "--ink":"#151A1F", "--ink-soft":"#4B535B", color:"#151A1F" } : {}) };
              return (
              <div className={`job-card ${draggedJobId===j.id ? "dragging" : ""}`} key={j.id} id={`job-card-${j.id}`}
                onClick={()=>{ if (highlightId===j.id) onHighlightHandled?.(); openDetail(j); }}
                draggable={canManage && !["Completed","Cancelled","Pending Approval"].includes(j.status)}
                onDragStart={(e)=>{ setDraggedJobId(j.id); e.dataTransfer.effectAllowed = "move"; }}
                onDragEnd={()=>{ setDraggedJobId(null); setDragOverCol(null); }}
                style={cardStyle} title="Click for full details">
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:6 }}>
                  <h5 style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{j.customer}</h5>
                  <SubscriptionBadge sub={activeSubscriptionFor(state, j)} jobCount={jobCountForCustomer(state, j)} />
                  {isExtraJobForGrowthPartner(state, j) && <ExtraJobBadge/>}
                </div>
                <div className="mono" style={{ fontSize:11, color:"var(--ink-soft)", marginTop:-4, marginBottom:4, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                  {j.id} · {j.service}
                </div>
                <div style={{ fontSize:11, color:"var(--ink-soft)", marginBottom:4 }}>Created {fmtDate(j.createdAt)} · {daysSince(j.createdAt)}d old</div>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <div className="avatars">
                    {j.assignees.length === 0 ? <span className="pill">Unassigned</span> :
                      j.assignees.map(a => <span className="avatar" key={a}>{state.employees.find(t=>t.id===a)?.initials}</span>)}
                  </div>
                  {j.checklist.length > 0 && <span className="pill">{j.checklist.filter(c=>c.done).length}/{j.checklist.length}</span>}
                </div>
                {col === "Pending Approval" && (role==="accounts"||ADMIN_LIKE.includes(role)) &&
                  <button className="btn btn-sm btn-primary" style={{marginTop:8,width:"100%"}} onClick={(e)=>{e.stopPropagation(); openDetail(j);}}>Review for approval</button>}
                {col === "Created" && (role==="ops_manager"||role==="pro_head"||ADMIN_LIKE.includes(role)) &&
                  <button className="btn btn-sm" style={{marginTop:8,width:"100%"}} onClick={(e)=>{e.stopPropagation(); setAssignFor(j);}}>Assign team</button>}
              </div>
              );})}
            {colJobs.length === 0 && <div style={{fontSize:12,color:"var(--ink-soft)",padding:"6px 6px"}}>—</div>}
            {colJobs.length > KANBAN_PAGE_SIZE && (
              <button className="btn btn-sm btn-ghost" style={{width:"100%",marginTop:4}}
                onClick={()=>setExpandedCols(prev=>({...prev,[col]:!prev[col]}))}>
                {isExpanded ? "Show less" : `Show ${colJobs.length - KANBAN_PAGE_SIZE} more`}
              </button>
            )}
          </div>
          );
        })}
      </div>
      )}

      {assignFor && <AssignModal job={assignFor} dispatch={dispatch} employees={state.employees} onClose={()=>setAssignFor(null)} />}
      {detail && <JobDetailModal job={detail} state={state} dispatch={dispatch} role={role} userId={userId} employees={state.employees} approvalTypes={state.approvalTypes} initialShowCancel={detailCancelOnOpen}
        onClose={()=>{ setDetailId(null); setDetailCancelOnOpen(false); }} onReassign={()=>{ setAssignFor(detail); setDetailId(null); }} />}
      {newJob && <NewJobCardModal state={state} dispatch={dispatch} onClose={()=>setNewJob(false)} />}
    </div>
  );
}

function NewJobCardModal({ state, dispatch, onClose }) {
  const [customer, setCustomer] = useState("");
  const [service, setService] = useState(SERVICES[0]);
  const [description, setDescription] = useState("");
  const activeSub = state.subscriptions.find(s => s.customer === customer && subStatusOf(s) !== "Cancelled" && subStatusOf(s) !== "Expired");

  return (
    <Modal title="New job card" sub="Creates a job card directly — needs Accounts approval before Operations can assign it." onClose={onClose} width={520}>
      <div className="field">
        <label>Customer</label>
        <input list="direct-job-customer-options" value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="Type or pick a customer" />
        <datalist id="direct-job-customer-options">{state.customers.map(c=><option key={c.id} value={c.name} />)}</datalist>
      </div>
      {customer && (
        activeSub ? (
          <div className="side-note" style={{marginTop:0}}><BadgeCheck size={13} style={{verticalAlign:-2,marginRight:4}}/>{customer} has an active {activeSub.tier} subscription — this job card will count as one of their included transactions once approved.</div>
        ) : (
          <div className="side-note" style={{marginTop:0}}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{customer} has no active subscription — this job card won't count against any package.</div>
        )
      )}
      <div className="field"><label>Service</label>
        <select value={service} onChange={e=>setService(e.target.value)}>
          {state.services.map(s=><option key={s}>{s}</option>)}
        </select>
      </div>
      <div className="field"><label>Transaction description</label><input value={description} onChange={e=>setDescription(e.target.value)} placeholder="e.g. QID Renewal — 2 employees" /></div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!customer.trim()} onClick={()=>{
          dispatch({type:"CREATE_DIRECT_JOB_CARD", customer:customer.trim(), service, description, by:"Sales"});
          onClose();
        }}>Submit for approval</button>
      </div>
    </Modal>
  );
}

function AssignModal({ job, dispatch, employees, onClose }) {
  // Admin-tier included alongside the ops team — someone like an Admin Executive in Operations
  // (e.g. handling Bank Account Opening job cards day to day) does real assignable work here too,
  // despite holding an admin role rather than one of the ops-specific ones.
  const opsTeam = employees.filter(t => isAssignable(t) && (t.roles.some(r => ADMIN_LIKE.includes(r)) || t.roles.includes("ops_member") || t.roles.includes("ops_manager") || t.roles.includes("pro_head") || t.roles.includes("pro")));
  const [selected, setSelected] = useState(job.assignees);
  const toggle = (id) => setSelected(sel => sel.includes(id) ? sel.filter(x=>x!==id) : [...sel, id]);
  return (
    <Modal title={`Assign ${job.id}`} sub={`${job.customer} — select one or more team members`} onClose={onClose}>
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {opsTeam.map(t => (
          <label key={t.id} style={{ display:"flex", alignItems:"center", gap:10, border:"1px solid var(--hair)", borderRadius:10, padding:"8px 10px" }}>
            <input type="checkbox" checked={selected.includes(t.id)} onChange={()=>toggle(t.id)} />
            <span className="avatar">{t.initials}</span>
            <div><div style={{fontSize:13}}>{t.name}</div><div style={{fontSize:11,color:"var(--ink-soft)"}}>{t.designation}</div></div>
          </label>
        ))}
      </div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={selected.length===0} onClick={()=>{ dispatch({type:"ASSIGN_JOB", id:job.id, assignees:selected, by:"Operations Manager"}); onClose(); }}>Assign</button>
      </div>
    </Modal>
  );
}

function JobDetailModal({ job, state, dispatch, role, userId, employees, approvalTypes=[], onClose, onReassign, initialShowCancel=false }) {
  const jobSub = state ? activeSubscriptionFor(state, job) : null;
  const isExtra = !!state && isExtraJobForGrowthPartner(state, job);
  const [cancelReason, setCancelReason] = useState("");
  const [showCancel, setShowCancel] = useState(initialShowCancel);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [newItemLabel, setNewItemLabel] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [downloading, setDownloading] = useState(false);
  const confirm = useConfirm();
  const isAdmin = ADMIN_LIKE.includes(role);
  const [customerQuery, setCustomerQuery] = useState(job.customer);
  const [customerBusy, setCustomerBusy] = useState(false);
  const [customerError, setCustomerError] = useState("");
  const matchedCustomer = state?.customers.find(c => c.name === customerQuery);
  const changeCustomer = async () => {
    if (!matchedCustomer) return;
    if (!(await confirm({
      title: `Move ${job.id} to ${matchedCustomer.name}?`,
      body: `This corrects which customer this job card belongs to. It does not move anything already created for "${job.customer}" under the old customer — such as invoices, subscriptions or KYC documents — those stay where they are and would need fixing separately.`,
      confirmLabel: "Change customer",
    }))) return;
    setCustomerBusy(true);
    setCustomerError("");
    try {
      await dispatch({ type: "CHANGE_JOB_CUSTOMER", id: job.id, customerId: matchedCustomer.id });
    } catch (err) {
      setCustomerError(err instanceof ApiError ? err.message : "Couldn't change the customer — please try again.");
    } finally {
      setCustomerBusy(false);
    }
  };
  // Admin-only override: the normal action row below disappears once a job card is Completed or
  // Cancelled (those are meant to be terminal for everyone else), but Admin needs to be able to
  // correct a wrong status regardless — including reopening a Cancelled or Completed job card.
  const JOB_STATUSES = ["Created","Assigned","In Progress","On Hold","Completed","Cancelled"];
  const [adminStatus, setAdminStatus] = useState(job.status);
  const [adminCancelReason, setAdminCancelReason] = useState("");
  const [adminStatusBusy, setAdminStatusBusy] = useState(false);
  const [adminStatusError, setAdminStatusError] = useState("");
  const changeStatusAdmin = async () => {
    setAdminStatusBusy(true);
    setAdminStatusError("");
    try {
      await dispatch({ type:"SET_JOB_STATUS", id:job.id, status:adminStatus, reason: adminStatus==="Cancelled" ? (adminCancelReason.trim() || "Changed by admin") : undefined, by:"Admin override" });
    } catch (err) {
      setAdminStatusError(err instanceof ApiError ? err.message : "Couldn't change status — please try again.");
    } finally {
      setAdminStatusBusy(false);
    }
  };
  const canManage = role === "ops_manager" || role === "ops_member" || role === "pro_head" || role === "pro" || ADMIN_LIKE.includes(role);
  const myDesignation = employees.find(e=>e.id===userId)?.designation;
  // Job Card Sign-off (Pending Approval -> Created) is Accounts-only by default, but — same as
  // completion approval below — an admin can additively grant it to other designations via
  // Approval Process Workflow (job_card_signoff), which the backend already honors; this was
  // missing here so an assigned designation approver never saw the button.
  const signoffApproverDesignations = approvalTypes.find(t=>t.key==="job_card_signoff")?.approverDesignations || [];
  const canApproveJob = role === "accounts" || ADMIN_LIKE.includes(role) || (myDesignation && signoffApproverDesignations.includes(myDesignation));
  // Marking a job card Completed needs Operations Manager sign-off — narrower than canManage,
  // which the assigned ops_member still needs for holds/checklist/cancel.
  const completionApproverDesignations = approvalTypes.find(t=>t.key==="job_card_completion")?.approverDesignations || [];
  const canCompleteJob = role === "ops_manager" || role === "pro_head" || ADMIN_LIKE.includes(role) || (myDesignation && completionApproverDesignations.includes(myDesignation));
  const allDone = job.checklist.length > 0 && job.checklist.every(c => c.done);
  const pendingApproval = job.status === "Pending Approval";
  const locked = ["Completed","Cancelled"].includes(job.status) || pendingApproval;

  const handleDelete = async () => {
    setConfirmDelete(false);
    try {
      await dispatch({type:"DELETE_JOB_CARD", id:job.id});
      onClose();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Couldn't delete — please try again.");
    }
  };

  return (
    <>
    <Modal title={<span style={{ display:"inline-flex", alignItems:"center", gap:10 }}>
        {job.id}
        <SubscriptionBadge sub={jobSub} big jobCount={state ? jobCountForCustomer(state, job) : null} />
        {isExtra && <ExtraJobBadge big/>}
      </span>} sub={`${job.customer} — ${job.service}${job.packageTier ? ` (${job.packageTier})` : ""}${job.description && job.description.trim().toLowerCase() !== job.service.trim().toLowerCase() ? " — "+job.description : ""}`} onClose={onClose} width={640}>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:-6, marginBottom:6 }}>
        <button className="btn btn-sm" disabled={downloading} onClick={async ()=>{
          setDownloading(true);
          try {
            const blob = await api.jobCards.downloadPdf(job.id);
            downloadBlob(`JobCard-${job.id}.pdf`, blob);
          } catch (err) {
            alert(err instanceof ApiError ? err.message : "Couldn't generate the PDF — please try again.");
          } finally {
            setDownloading(false);
          }
        }}><Download size={13}/> {downloading ? "Generating…" : "Download PDF"}</button>
        {ADMIN_LIKE.includes(role) && (
          <button className="btn btn-sm btn-ghost" style={{color:"var(--danger)"}} onClick={()=>setConfirmDelete(true)}><Trash2 size={13}/> Delete job card</button>
        )}
      </div>
      <Rail steps={["Created","Assigned","In Progress","Completed"]} current={["Completed","Cancelled"].includes(job.status) ? "Completed" : job.status} />
      <div style={{ fontSize:12, color:"var(--ink-soft)", marginTop:8 }}>
        {job.leadCreatorName && <>Lead by <strong style={{color:"var(--ink)"}}>{job.leadCreatorName}</strong> · </>}
        {daysSince(job.createdAt)} day{daysSince(job.createdAt)===1?"":"s"} old
      </div>

      {pendingApproval && (
        <div className="agw-card" style={{ marginTop: 14, borderColor:"#F2C089", background:"var(--gold-tint)" }}>
          <strong style={{ fontSize:13 }}>Awaiting Accounts approval</strong>
          <p className="modal-sub" style={{ marginBottom: canApproveJob ? 10 : 0 }}>This job card was created directly and needs Accounts sign-off before Operations can assign a team.{job.createdBy && ` Requested by ${job.createdBy}.`}</p>
          {canApproveJob ? (
            <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
              <button className="btn btn-primary" onClick={()=>{ dispatch({type:"APPROVE_JOB_CARD", id:job.id, by:"Accounts"}); }}>Approve</button>
              <button className="btn" style={{ color:"var(--danger)" }} onClick={()=>setShowReject(true)}>Reject</button>
            </div>
          ) : null}
          {showReject && (
            <div style={{ marginTop: 10 }}>
              <div className="field"><label>Reason for rejection</label><textarea rows={2} value={rejectReason} onChange={e=>setRejectReason(e.target.value)} placeholder="e.g. No active subscription, needs a quotation instead..." /></div>
              <div style={{ display:"flex", justifyContent:"flex-end", gap:8 }}>
                <button className="btn btn-sm" onClick={()=>setShowReject(false)}>Back</button>
                <button className="btn btn-sm btn-primary" style={{ background:"var(--danger)", borderColor:"var(--danger)" }} disabled={!rejectReason}
                  onClick={()=>{ dispatch({type:"REJECT_JOB_CARD", id:job.id, reason:rejectReason, by:"Accounts"}); onClose(); }}>Confirm rejection</button>
              </div>
            </div>
          )}
        </div>
      )}

      {canManage && !locked && (
        <div className="row2" style={{ marginTop: 14 }}>
          <div className="field"><label>Priority</label>
            <select value={job.priority} onChange={e=>dispatch({type:"UPDATE_JOB_CARD", id:job.id, payload:{priority:e.target.value}})}>
              {["Low","Normal","High","Urgent"].map(p=><option key={p}>{p}</option>)}
            </select>
          </div>
          <div className="field"><label>Target completion date</label>
            <input type="date" value={job.targetDate} onChange={e=>dispatch({type:"UPDATE_JOB_CARD", id:job.id, payload:{targetDate:e.target.value}})} />
          </div>
        </div>
      )}

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop: 14 }}>
        <strong style={{ fontSize:13 }}>Assigned team</strong>
        {canManage && !locked && <button className="btn btn-sm" onClick={onReassign}>Edit assignment</button>}
      </div>
      <div style={{ display:"flex", gap:8, marginTop:8, flexWrap:"wrap" }}>
        {job.assignees.length === 0 ? <span className="pill">{pendingApproval ? "Not yet assignable" : "Unassigned"}</span> :
          job.assignees.map(a => { const t = employees.find(x=>x.id===a); return <span key={a} className="pill"><span className="avatar" style={{marginLeft:-8,marginRight:6}}>{t?.initials}</span>{t?.name}</span>; })}
      </div>

      <div style={{ marginTop: 16 }}>
        <strong style={{ fontSize:13 }}>Checklist</strong>
        <div style={{ marginTop:6 }}>
          {job.checklist.length === 0 && <div className="side-note">No checklist items yet — add one below, or Admin can set a default under Checklist Templates.</div>}
          {job.checklist.map(item => (
            <div className="checklist-item" key={item.id}>
              <span className={`checkbox ${item.done ? "checked":""}`} onClick={()=>canManage && !locked && dispatch({type:"TOGGLE_CHECKLIST_ITEM", jobId:job.id, itemId:item.id})} style={{cursor: canManage && !locked ?"pointer":"default"}}>{item.done && <Check size={12}/>}</span>
              <span style={{ flex:1, textDecoration: item.done ? "line-through":"none", color: item.done? "var(--ink-soft)":"var(--ink)", cursor: canManage && !locked ?"pointer":"default" }}
                onClick={()=>canManage && !locked && dispatch({type:"TOGGLE_CHECKLIST_ITEM", jobId:job.id, itemId:item.id})}>{item.label}</span>
              {canManage && !locked && <button className="btn btn-sm btn-ghost" style={{color:"var(--danger)"}} onClick={async ()=>{
                if (await confirm({ title:"Remove this checklist item?", body:item.label, confirmLabel:"Remove" }))
                  dispatch({type:"REMOVE_JOB_CHECKLIST_ITEM", jobId:job.id, itemId:item.id});
              }}><Trash2 size={12}/></button>}
            </div>
          ))}
        </div>
        {canManage && !locked && (
          <div style={{ display:"flex", gap:6, marginTop: 10 }}>
            <input style={{ flex:1, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", fontSize:13 }} placeholder="Add a checklist item" value={newItemLabel} onChange={e=>setNewItemLabel(e.target.value)} />
            <button className="btn btn-sm" onClick={()=>{ if(newItemLabel.trim()){ dispatch({type:"ADD_JOB_CHECKLIST_ITEM", jobId:job.id, label:newItemLabel.trim()}); setNewItemLabel(""); } }}><Plus size={13}/> Add</button>
          </div>
        )}
      </div>

      {job.status === "Cancelled" && job.cancelReason && <div className="side-note" style={{ borderColor:"#EFC3BC", background:"var(--danger-tint)" }}><Ban size={13} style={{verticalAlign:-2,marginRight:4}}/>Cancelled: {job.cancelReason}</div>}

      {canManage && !pendingApproval && !["Completed","Cancelled"].includes(job.status) && job.assignees.length > 0 && (
        <div style={{ display:"flex", gap:8, marginTop: 18, flexWrap:"wrap", alignItems:"center" }}>
          {job.status !== "On Hold" && <button className="btn" onClick={()=>dispatch({type:"SET_JOB_STATUS", id:job.id, status:"On Hold", by:"Operations"})}>Put on hold</button>}
          {job.status === "On Hold" && <button className="btn" onClick={()=>dispatch({type:"SET_JOB_STATUS", id:job.id, status:"In Progress", by:"Operations"})}>Resume</button>}
          {canCompleteJob ? (
            <button className="btn btn-primary" disabled={!allDone} onClick={()=>{ dispatch({type:"SET_JOB_STATUS", id:job.id, status:"Completed", by:"Operations"}); onClose(); }}>
              Mark completed{!allDone && " (finish checklist first)"}
            </button>
          ) : allDone && (
            <span className="side-note" style={{marginTop:0}}>Checklist done — ask your Operations Manager to mark this complete.</span>
          )}
          <button className="btn" style={{ color:"var(--danger)" }} onClick={()=>setShowCancel(true)}>Cancel job</button>
        </div>
      )}

      {isAdmin && !pendingApproval && (
        <div className="agw-card" style={{ marginTop: 14 }}>
          <strong style={{ fontSize:13 }}>Admin: change status</strong>
          <p className="modal-sub" style={{ marginTop:4, marginBottom:8 }}>Overrides the normal workflow directly — including reopening a Completed or Cancelled job card.</p>
          <div style={{ display:"flex", gap:8, flexWrap:"wrap", alignItems:"center" }}>
            <select value={adminStatus} onChange={e=>setAdminStatus(e.target.value)} style={{ maxWidth:160 }}>
              {JOB_STATUSES.map(s=><option key={s}>{s}</option>)}
            </select>
            {adminStatus === "Cancelled" && (
              <input style={{ flex:1, minWidth:180, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", fontSize:13 }}
                placeholder="Cancellation reason (optional)" value={adminCancelReason} onChange={e=>setAdminCancelReason(e.target.value)} />
            )}
            <button className="btn btn-primary" disabled={adminStatusBusy || adminStatus===job.status} onClick={changeStatusAdmin}>
              {adminStatusBusy ? "Changing…" : "Change status"}
            </button>
          </div>
          {adminStatusError && <div className="side-note" style={{ color:"var(--danger)", marginTop:8, marginBottom:0 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{adminStatusError}</div>}
        </div>
      )}

      {isAdmin && !pendingApproval && (
        <div className="agw-card" style={{ marginTop: 14 }}>
          <strong style={{ fontSize:13 }}>Admin: change customer</strong>
          <p className="modal-sub" style={{ marginTop:4, marginBottom:8 }}>For mistake correction — moves this job card to a different existing customer, at any status including Completed. It only repoints this job card; anything already created under the old customer (invoices, subscriptions, documents) stays as is.</p>
          <div style={{ display:"flex", gap:8, flexWrap:"wrap", alignItems:"center" }}>
            <input style={{ flex:1, minWidth:200, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", fontSize:13 }}
              list="job-customer-options" placeholder="Type or pick the correct customer"
              value={customerQuery} onChange={e=>{ setCustomerQuery(e.target.value); setCustomerError(""); }} />
            <datalist id="job-customer-options">{state?.customers.map(c=><option key={c.id} value={c.name} />)}</datalist>
            <button className="btn btn-primary" disabled={customerBusy || !matchedCustomer || matchedCustomer.id === job.customerId} onClick={changeCustomer}>
              {customerBusy ? "Changing…" : "Change customer"}
            </button>
          </div>
          {customerQuery && !matchedCustomer && <div className="side-note" style={{ marginTop:8, marginBottom:0 }}>No customer matches that name exactly — pick one from the list.</div>}
          {customerError && <div className="side-note" style={{ color:"var(--danger)", marginTop:8, marginBottom:0 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{customerError}</div>}
        </div>
      )}

      {showCancel && (
        <div className="agw-card" style={{ marginTop: 14 }}>
          <div className="field"><label>Cancellation reason</label><textarea rows={2} value={cancelReason} onChange={e=>setCancelReason(e.target.value)} placeholder="e.g. Client withdrew, documentation issue..." /></div>
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8 }}>
            <button className="btn btn-sm" onClick={()=>setShowCancel(false)}>Back</button>
            <button className="btn btn-sm btn-primary" style={{ background:"var(--danger)", borderColor:"var(--danger)" }} disabled={!cancelReason}
              onClick={()=>{ dispatch({type:"SET_JOB_STATUS", id:job.id, status:"Cancelled", reason:cancelReason, by:"Operations"}); onClose(); }}>Confirm cancellation</button>
          </div>
        </div>
      )}

      <div style={{ marginTop: 18 }}>
        <strong style={{ fontSize:13 }}>Activity log</strong>
        <div style={{ marginTop:8, maxHeight:260, overflowY:"auto" }}>
          {(!job.statusLog || job.statusLog.length === 0) ? <div className="side-note">No activity recorded yet.</div> : (
            [...job.statusLog].reverse().map((l, i) => {
              const Icon = l.status === "Comment" ? MessageCircle : l.status === "Checklist" ? Check : l.status === "Assigned" ? UserPlus : l.status === "Updated" ? Pencil : ClipboardList;
              const by = employees.find(e=>e.id===l.by)?.name || l.by || "System";
              return (
                <div key={i} style={{ display:"flex", gap:10, padding:"8px 0", borderBottom: i===job.statusLog.length-1 ? "none" : "1px solid var(--hair)" }}>
                  <Icon size={14} style={{ marginTop:2, color:"var(--ink-soft)", flexShrink:0 }} />
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13 }}>{l.note || l.status}</div>
                    <div style={{ fontSize:11, color:"var(--ink-soft)" }}>{by} · {fmtDate(l.at)}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
        <div style={{ display:"flex", gap:6, marginTop: 10 }}>
          <input style={{ flex:1, border:"1px solid var(--hair)", borderRadius:10, padding:"7px 10px", fontSize:13 }} placeholder="Add a comment"
            value={newComment} onChange={e=>setNewComment(e.target.value)}
            onKeyDown={e=>{ if(e.key==="Enter" && newComment.trim()){ dispatch({type:"ADD_JOB_COMMENT", id:job.id, note:newComment.trim()}); setNewComment(""); } }} />
          <button className="btn btn-sm" onClick={()=>{ if(newComment.trim()){ dispatch({type:"ADD_JOB_COMMENT", id:job.id, note:newComment.trim()}); setNewComment(""); } }}><MessageCircle size={13}/> Comment</button>
        </div>
      </div>
    </Modal>
    {confirmDelete && (
      <ConfirmModal title={`Delete ${job.id}?`} body={`${job.customer} — ${job.service}. This permanently deletes the job card and its history. This can't be undone.`}
        confirmLabel="Delete" onConfirm={handleDelete} onClose={()=>setConfirmDelete(false)} />
    )}
    </>
  );
}

/* ---------------------------------------------------------------------- */
/* INCENTIVES                                                              */
/* ---------------------------------------------------------------------- */

// Illustrative incentive calculation for one employee, summed across all of their roles.
// Mirrors the per-role logic in IncentivesPage — Government Fee quotations/invoices are pass-through and excluded.
// Shared period filtering for Dashboard and Reports.
const PERIODS = [
  { key:"today", label:"Today" },
  { key:"week", label:"This Week" },
  { key:"month", label:"This Month" },
  { key:"year", label:"This Year" },
  { key:"all", label:"All Time" },
  { key:"custom", label:"Custom" },
];

function periodRange(period, customFrom, customTo) {
  const today = daysFromNow(0);
  if (period === "today") return [today, today];
  if (period === "week") return [daysFromNow(-6), today];
  if (period === "month") { const d = new Date(); return [`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-01`, today]; }
  if (period === "year") { const d = new Date(); return [`${d.getFullYear()}-01-01`, today]; }
  if (period === "custom") return [customFrom || today, customTo || today];
  return [null, null]; // all time
}
// The immediately preceding stretch of equal length to `range` — "This Month" compares against
// the same number of days just before the 1st, "This Week" against the 7 days before that, etc.
// Returns [null, null] (no comparison) for "All Time", which has no meaningful prior period.
function previousPeriodRange(range) {
  if (!range[0] || !range[1]) return [null, null];
  const from = new Date(range[0] + "T00:00:00");
  const to = new Date(range[1] + "T00:00:00");
  const days = Math.round((to - from) / 86400000) + 1;
  const prevTo = new Date(from); prevTo.setDate(prevTo.getDate() - 1);
  const prevFrom = new Date(prevTo); prevFrom.setDate(prevFrom.getDate() - (days - 1));
  const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return [fmt(prevFrom), fmt(prevTo)];
}
// Real period-over-period change for a KPI card's trend badge — null (no badge shown) when
// there's nothing to meaningfully compare against, rather than a misleading "+100%"/"-100%" off
// a zero baseline.
function pctChange(current, previous) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}
function inRange(dateStr, range) {
  if (!dateStr) return false;
  if (!range[0]) return true;
  // Bounds are always plain "YYYY-MM-DD"; dateStr from the DB is often a full timestamp
  // ("YYYY-MM-DD HH:MM:SS"). Comparing the full strings breaks the upper bound for anything dated
  // today: "2026-07-30 07:25:17" sorts AFTER "2026-07-30" lexicographically (same prefix, then
  // longer), so today's own leads/deals/etc. would fail `<= range[1]` and vanish from their own
  // creation/assignment day. Truncating to the date portion before comparing fixes that everywhere.
  const d = String(dateStr).slice(0, 10);
  return d >= range[0] && d <= range[1];
}

function PeriodFilter({ period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
      <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
        {PERIODS.map(p => (
          <button key={p.key} className={`tab ${period===p.key?"active":""}`} onClick={()=>setPeriod(p.key)}>{p.label}</button>
        ))}
      </div>
      {period === "custom" && (
        <div style={{ display:"flex", gap:6, alignItems:"center" }}>
          <input type="date" value={customFrom} onChange={e=>setCustomFrom(e.target.value)} style={{ border:"1px solid var(--hair)", borderRadius:10, padding:"5px 8px", fontSize:12.5 }} />
          <span style={{ fontSize:12, color:"var(--ink-soft)" }}>to</span>
          <input type="date" value={customTo} onChange={e=>setCustomTo(e.target.value)} style={{ border:"1px solid var(--hair)", borderRadius:10, padding:"5px 8px", fontSize:12.5 }} />
        </div>
      )}
    </div>
  );
}

function usePeriod(defaultPeriod = "month") {
  const [period, setPeriod] = useState(defaultPeriod);
  const [customFrom, setCustomFrom] = useState(daysFromNow(-30));
  const [customTo, setCustomTo] = useState(daysFromNow(0));
  const range = periodRange(period, customFrom, customTo);
  return { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range };
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const INCENTIVE_STATUS_LABEL = { estimated: "Pending Approval", verified: "Verified", paid: "Paid", rejected: "Rejected", revoked: "Revoked" };
// Reuses the shared statusTone() mapping where the label already exists there (Paid, Rejected,
// Pending Approval) — only "Verified"/"Revoked" need an explicit tone of their own.
const incentiveStatusTone = (status) => status === "verified" ? "info" : status === "revoked" ? "danger" : statusTone(INCENTIVE_STATUS_LABEL[status] || status);

function IncentivesPage({ state, dispatch, role, userId, glassTheme }) {
  const isAdmin = ADMIN_LIKE.includes(role);
  const [tab, setTab] = useState(isAdmin ? "approvals" : "mine");
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const myLines = state.myIncentiveLines || [];
  const totals = { estimated: 0, verified: 0, paid: 0 };
  myLines.forEach(l => { if (totals[l.status] != null) totals[l.status] += Number(l.final_amount); });

  const exportMine = () => exportCSV("my-incentives.csv", ["Customer","Quotation","Collected (PF)","Rate","Incentive","Status","Date"],
    myLines.map(l => [l.customer, l.quotation_id, l.base_amount, (Number(l.rate)*100).toFixed(1)+"%", l.final_amount, INCENTIVE_STATUS_LABEL[l.status], fmtDate(l.created_at)]));
  const downloadMinePdf = async () => {
    setDownloadingPdf(true);
    try { downloadBlob("my-incentive-report.pdf", await api.incentives.myReportPdf()); }
    catch { alert("Couldn't download the report — please try again."); }
    finally { setDownloadingPdf(false); }
  };

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div className="tabbar">
        <button className={`tab ${tab==="mine"?"active":""}`} onClick={()=>setTab("mine")}>My incentives</button>
        {isAdmin && <button className={`tab ${tab==="approvals"?"active":""}`} onClick={()=>setTab("approvals")}>Approvals</button>}
        {isAdmin && <button className={`tab ${tab==="settings"?"active":""}`} onClick={()=>setTab("settings")}>Settings</button>}
      </div>

      {tab === "mine" && (
        <div>
          <div className="side-note" style={{ marginTop:0, marginBottom:16 }}>
            <AlertTriangle size={13} style={{verticalAlign:-2, marginRight:4}}/>Only Professional Fee revenue counts toward incentives — Government Fee amounts are pass-through and always excluded.
          </div>
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginBottom:10 }}>
            <button className="btn btn-sm" disabled={myLines.length===0} onClick={exportMine}><Download size={13}/> Export CSV</button>
            <button className="btn btn-sm" disabled={myLines.length===0 || downloadingPdf} onClick={downloadMinePdf}><FileText size={13}/> {downloadingPdf ? "Preparing…" : "Download PDF report"}</button>
          </div>
          <div className="agw-grid" style={{ gridTemplateColumns: "repeat(3,1fr)", marginBottom: 18 }}>
            <div className="agw-card" style={{ borderColor: "#F2C089" }}>
              <div className="kpi-label">Pending approval</div>
              <div className="kpi-value disp" style={{ color:"var(--gold)" }}>{money(totals.estimated)}</div>
            </div>
            <div className="agw-card" style={{ borderColor: "#F2C089" }}>
              <div className="kpi-label">Verified, awaiting payout</div>
              <div className="kpi-value disp" style={{ color:"var(--gold)" }}>{money(totals.verified)}</div>
            </div>
            <div className="agw-card" style={{ borderColor: "#F2C089" }}>
              <div className="kpi-label">Paid out</div>
              <div className="kpi-value disp" style={{ color:"var(--gold)" }}>{money(totals.paid)}</div>
            </div>
          </div>
          <div className="agw-card" style={{ padding:0 }}>
            <table className="agw-table">
              <thead><tr><th>Customer</th><th>Quotation</th><th>Collected (PF)</th><th>Rate</th><th>Incentive</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                {myLines.length === 0 && <tr><td colSpan={7} style={{color:"var(--ink-soft)"}}>No incentives yet.</td></tr>}
                {myLines.map(l => (
                  <tr key={l.id}>
                    <td>{l.customer}</td>
                    <td className="mono">{l.quotation_id}</td>
                    <td className="mono">{money(l.base_amount)}</td>
                    <td className="mono">{(Number(l.rate) * 100).toFixed(1)}%</td>
                    <td className="mono">{money(l.final_amount)}</td>
                    <td>
                      <Stamp tone={incentiveStatusTone(l.status)}>{INCENTIVE_STATUS_LABEL[l.status]}</Stamp>
                      {l.refund_flagged_at && <AlertTriangle size={12} style={{ marginLeft:6, color:"var(--danger)", verticalAlign:-1 }} />}
                    </td>
                    <td>{fmtDate(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "approvals" && isAdmin && <IncentiveApprovals state={state} dispatch={dispatch} />}
      {tab === "settings" && isAdmin && <IncentiveSettingsAdmin state={state} dispatch={dispatch} />}
    </div>
  );
}

function IncentiveApprovals({ state, dispatch }) {
  const [tab, setTab] = useState("estimated");
  const [verifying, setVerifying] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const confirm = useConfirm();
  const lines = state.incentiveLines || [];
  const STATUS_TABS = [
    { key:"estimated", label:"Pending Approval" },
    { key:"verified", label:"Verified" },
    { key:"paid", label:"Paid" },
    { key:"closed", label:"Rejected/Revoked" },
  ];
  const rowsFor = (key) => key === "closed" ? lines.filter(l=>l.status==="rejected"||l.status==="revoked") : lines.filter(l=>l.status===key);
  const filtered = rowsFor(tab);

  const markPaid = async (l) => {
    if (await confirm({ title:`Mark ${l.id} as paid?`, body:`${l.salesperson_name} — ${money(l.final_amount)}.`, confirmLabel:"Mark paid" })) {
      dispatch({ type:"PAY_INCENTIVE_LINE", id:l.id });
    }
  };

  const exportRows = () => exportCSV(`incentives-${tab}.csv`, ["Salesperson","Customer","Quotation","Collected (PF)","Incentive","Status","Date"],
    filtered.map(l => [l.salesperson_name, l.customer, l.quotation_id, l.base_amount, l.final_amount, INCENTIVE_STATUS_LABEL[l.status], fmtDate(l.created_at)]));

  return (
    <div>
      <div className="tabbar" style={{ justifyContent:"space-between", display:"flex", flexWrap:"wrap" }}>
        <div style={{ display:"flex" }}>
          {STATUS_TABS.map(t => <button key={t.key} className={`tab ${tab===t.key?"active":""}`} onClick={()=>setTab(t.key)}>{t.label} ({rowsFor(t.key).length})</button>)}
        </div>
        <button className="btn btn-sm" disabled={filtered.length===0} onClick={exportRows}><Download size={13}/> Export CSV</button>
      </div>
      <div className="agw-card" style={{ padding:0 }}>
        <table className="agw-table">
          <thead><tr><th>Salesperson</th><th>Customer</th><th>Quotation</th><th>Collected (PF)</th><th>Incentive</th><th>Date</th><th></th></tr></thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={7} style={{color:"var(--ink-soft)"}}>Nothing here.</td></tr>}
            {filtered.map(l => (
              <tr key={l.id}>
                <td>{l.salesperson_name}</td>
                <td>{l.customer}</td>
                <td className="mono">{l.quotation_id}</td>
                <td className="mono">{money(l.base_amount)}</td>
                <td className="mono">{money(l.final_amount)}</td>
                <td>{fmtDate(l.created_at)}</td>
                <td style={{ display:"flex", gap:6, alignItems:"center" }}>
                  {l.refund_flagged_at && (l.status==="estimated"||l.status==="verified"||l.status==="paid") && (
                    <span title="A refund was recorded on this quotation — review before approving further">
                      <AlertTriangle size={14} style={{ color:"var(--danger)" }} />
                    </span>
                  )}
                  {l.status === "estimated" && <>
                    <button className="btn btn-sm btn-primary" onClick={()=>setVerifying(l)}>Verify</button>
                    <button className="btn btn-sm" onClick={()=>setRejecting(l)}>Reject</button>
                  </>}
                  {l.status === "verified" && <>
                    <button className="btn btn-sm btn-primary" onClick={()=>markPaid(l)}>Mark paid</button>
                    <button className="btn btn-sm" onClick={()=>setRevoking(l)}>Revoke</button>
                  </>}
                  {l.status === "paid" && <button className="btn btn-sm" onClick={()=>setRevoking(l)}>Revoke</button>}
                  {l.status === "rejected" && <span style={{ fontSize:12, color:"var(--ink-soft)" }}>{l.reject_reason}</span>}
                  {l.status === "revoked" && <span style={{ fontSize:12, color:"var(--ink-soft)" }}>{l.revoke_reason}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {verifying && <IncentiveVerifyModal line={verifying} dispatch={dispatch} onClose={()=>setVerifying(null)} />}
      {rejecting && <IncentiveReasonModal title={`Reject ${rejecting.id}?`} confirmLabel="Reject"
        onConfirm={(reason)=>dispatch({ type:"REJECT_INCENTIVE_LINE", id:rejecting.id, reason })} onClose={()=>setRejecting(null)} />}
      {revoking && <IncentiveReasonModal title={`Revoke ${revoking.id}?`} confirmLabel="Revoke"
        onConfirm={(reason)=>dispatch({ type:"REVOKE_INCENTIVE_LINE", id:revoking.id, reason })} onClose={()=>setRevoking(null)} />}
    </div>
  );
}

function IncentiveReasonModal({ title, confirmLabel, onConfirm, onClose }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    if (!reason.trim()) { setError("A reason is required"); return; }
    setBusy(true);
    try { await onConfirm(reason.trim()); onClose(); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Couldn't save — please try again."); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose}>
      <div className="field"><label>Reason</label><textarea rows={3} value={reason} onChange={e=>setReason(e.target.value)} /></div>
      {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:8 }}>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy} onClick={submit}>{busy ? "Saving…" : confirmLabel}</button>
      </div>
    </Modal>
  );
}

// Mirrors calcFlatIncentive's exact formula (src/utils/incentiveCalc.js) for a live preview —
// the server recomputes with the same formula on save, using the line's own stored `rate`
// (already blended for a slab line), so this preview always matches what actually gets saved.
function IncentiveVerifyModal({ line, dispatch, onClose }) {
  const [bankCharges, setBankCharges] = useState(0);
  const [otherCosts, setOtherCosts] = useState(0);
  const [overrideFinal, setOverrideFinal] = useState(false);
  const [finalAmountOverride, setFinalAmountOverride] = useState(line.final_amount);
  const [overrideNote, setOverrideNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const net = Math.max(0, Number(line.base_amount) - (Number(bankCharges) || 0) - (Number(otherCosts) || 0));
  const calculated = Math.round((net * Number(line.rate) + Number.EPSILON) * 100) / 100;
  const naturalFinal = Math.round(calculated + Number.EPSILON);

  const save = async () => {
    setError("");
    if (overrideFinal && Math.abs(Number(finalAmountOverride) - naturalFinal) > 0.005 && !overrideNote.trim()) {
      setError("A note is required when overriding the amount");
      return;
    }
    setBusy(true);
    try {
      await dispatch({ type:"VERIFY_INCENTIVE_LINE", id: line.id, payload:{
        bankCharges: Number(bankCharges) || 0, otherCosts: Number(otherCosts) || 0,
        finalAmountOverride: overrideFinal ? Number(finalAmountOverride) : undefined,
        overrideNote: overrideFinal ? overrideNote.trim() : undefined,
      }});
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't verify — please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Verify ${line.id}`} sub={`${line.salesperson_name || ""} — ${line.customer}`} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Bank charges</label><input type="number" value={bankCharges} onChange={e=>setBankCharges(e.target.value)} /></div>
        <div className="field"><label>Other costs</label><input type="number" value={otherCosts} onChange={e=>setOtherCosts(e.target.value)} /></div>
      </div>
      <div className="side-note" style={{ marginTop:4 }}>Net {money(net)} × {(Number(line.rate) * 100).toFixed(1)}% = {money(calculated)} → rounds to <strong>{money(naturalFinal)}</strong></div>
      <label style={{ display:"flex", alignItems:"center", gap:6, marginTop:10, fontSize:13 }}>
        <input type="checkbox" checked={overrideFinal} onChange={e=>{ setOverrideFinal(e.target.checked); setFinalAmountOverride(naturalFinal); }} /> Override the final payout amount
      </label>
      {overrideFinal && <>
        <div className="field"><label>Final amount (QAR)</label><input type="number" value={finalAmountOverride} onChange={e=>setFinalAmountOverride(e.target.value)} /></div>
        <div className="field"><label>Note (required)</label><input value={overrideNote} onChange={e=>setOverrideNote(e.target.value)} placeholder="Why this differs from the calculated amount" /></div>
      </>}
      {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:8 }}>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Verify"}</button>
      </div>
    </Modal>
  );
}

function IncentiveSettingsAdmin({ state, dispatch }) {
  const [configuring, setConfiguring] = useState(null);
  const [planModal, setPlanModal] = useState(null); // {} = new plan, a plan object = editing, null = closed
  const [removePlan, setRemovePlan] = useState(null);
  const [downloadingFor, setDownloadingFor] = useState(null);
  const plans = state.incentivePlans || [];
  const planName = (id) => plans.find(p=>p.id===id)?.name || "—";

  const downloadReport = async (u) => {
    setDownloadingFor(u.id);
    try { downloadBlob(`${u.name.replace(/\s+/g,"-")}-incentive-report.pdf`, await api.incentives.salespersonReportPdf(u.id)); }
    catch { alert("Couldn't download the report — please try again."); }
    finally { setDownloadingFor(null); }
  };

  return (
    <div>
      <div className="agw-card" style={{ padding:0, marginBottom:18 }}>
        <strong style={{ fontSize:13, display:"block", padding:"12px 14px 0" }}>Salesperson setup</strong>
        <table className="agw-table">
          <thead><tr><th>Name</th><th>Type</th><th>Rate / Plan</th><th></th></tr></thead>
          <tbody>
            {(state.incentiveSettings || []).map(u => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.incentiveType ? (u.incentiveType === "flat" ? "Flat rate" : "Slab plan") : <span style={{ color:"var(--ink-soft)" }}>Not configured</span>}</td>
                <td className="mono">{u.incentiveType === "flat" ? `${(Number(u.defaultRate) * 100).toFixed(1)}%` : u.incentiveType === "slab" ? planName(u.incentivePlanId) : "—"}</td>
                <td style={{ display:"flex", gap:6 }}>
                  <button className="btn btn-sm" onClick={()=>setConfiguring(u)}>Configure</button>
                  <button className="btn btn-sm btn-ghost" disabled={downloadingFor===u.id} onClick={()=>downloadReport(u)} title="Download incentive report (PDF)"><FileText size={13}/></button>
                </td>
              </tr>
            ))}
            {(state.incentiveSettings || []).length === 0 && <tr><td colSpan={4} style={{ color:"var(--ink-soft)" }}>No users found.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="agw-card" style={{ padding:0 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"12px 14px 0" }}>
          <strong style={{ fontSize:13 }}>Slab plans</strong>
          <button className="btn btn-sm" onClick={()=>setPlanModal({})}>+ New plan</button>
        </div>
        <table className="agw-table">
          <thead><tr><th>Name</th><th>Slabs</th><th></th></tr></thead>
          <tbody>
            {plans.map(p => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td style={{ fontSize:12 }}>{(p.slabs || []).map((s,i) => <span key={i} style={{ marginRight:10 }}>{s.to == null ? `${s.from}+` : `${s.from}–${s.to}`}: {(Number(s.rate) * 100).toFixed(0)}%</span>)}</td>
                <td><RowActions onEdit={()=>setPlanModal(p)} onRemove={()=>setRemovePlan(p)} /></td>
              </tr>
            ))}
            {plans.length === 0 && <tr><td colSpan={3} style={{ color:"var(--ink-soft)" }}>No slab plans yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {configuring && <IncentiveUserSettingsModal user={configuring} plans={plans} dispatch={dispatch} onClose={()=>setConfiguring(null)} />}
      {planModal && <IncentivePlanModal plan={planModal.id ? planModal : null} dispatch={dispatch} onClose={()=>setPlanModal(null)} />}
      {removePlan && <ConfirmModal title={`Delete "${removePlan.name}"?`} body="Anyone currently on this plan will show as Not Configured until given a new one." confirmLabel="Delete"
        onConfirm={()=>dispatch({ type:"DELETE_INCENTIVE_PLAN", id:removePlan.id })} onClose={()=>setRemovePlan(null)} />}
    </div>
  );
}

function IncentiveUserSettingsModal({ user, plans, dispatch, onClose }) {
  const [incentiveType, setIncentiveType] = useState(user.incentiveType || "flat");
  const [ratePct, setRatePct] = useState(user.defaultRate != null ? Math.round(Number(user.defaultRate) * 1000) / 10 : "");
  const [planId, setPlanId] = useState(user.incentivePlanId || plans[0]?.id || "");
  const [effectiveFrom, setEffectiveFrom] = useState(daysFromNow(0));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError("");
    if (incentiveType === "flat" && ratePct === "") { setError("Enter a rate"); return; }
    if (incentiveType === "slab" && !planId) { setError("Pick a plan"); return; }
    setBusy(true);
    try {
      await dispatch({ type:"UPDATE_INCENTIVE_SETTINGS", userId:user.id, payload:{
        incentiveType, rate: incentiveType === "flat" ? Number(ratePct) / 100 : undefined,
        planId: incentiveType === "slab" ? planId : undefined, effectiveFrom,
      }});
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Incentive setup — ${user.name}`} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Type</label>
          <select value={incentiveType} onChange={e=>setIncentiveType(e.target.value)}>
            <option value="flat">Flat rate</option>
            <option value="slab">Slab plan</option>
          </select>
        </div>
        <div className="field"><label>Effective from</label><input type="date" value={effectiveFrom} onChange={e=>setEffectiveFrom(e.target.value)} /></div>
      </div>
      {incentiveType === "flat"
        ? <div className="field"><label>Rate (%)</label><input type="number" value={ratePct} onChange={e=>setRatePct(e.target.value)} placeholder="e.g. 35" /></div>
        : <div className="field"><label>Plan</label>
            <select value={planId} onChange={e=>setPlanId(e.target.value)}>
              {plans.length === 0 && <option value="">No plans yet — create one first</option>}
              {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>}
      {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:8 }}>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </Modal>
  );
}

// `from` for each slab is derived, not entered — calcSlabIncentive (incentiveCalc.js) only ever
// walks slabs using each one's `to`, so the admin only needs to set where a band ends and its
// rate; this just computes a readable "from" for display from the previous band's end.
function IncentivePlanModal({ plan, dispatch, onClose }) {
  const [name, setName] = useState(plan?.name || "");
  const toPct = (r) => (r == null ? "" : Math.round(Number(r) * 1000) / 10);
  const fromPct = (p) => (p === "" || p == null ? 0 : Number(p) / 100);
  const [rows, setRows] = useState(() => plan?.slabs?.length
    ? plan.slabs.map(s => ({ to: s.to == null ? "" : s.to, ratePct: toPct(s.rate), openEnded: s.to == null }))
    : [{ to: "", ratePct: "", openEnded: false }, { to: "", ratePct: "", openEnded: true }]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const updateRow = (i, patch) => setRows(rs => rs.map((r, idx) => idx === i ? { ...r, ...patch } : r));
  const addRow = () => setRows(rs => {
    const copy = [...rs];
    copy[copy.length - 1] = { ...copy[copy.length - 1], openEnded: false };
    copy.push({ to: "", ratePct: "", openEnded: true });
    return copy;
  });
  const removeRow = (i) => setRows(rs => {
    if (rs.length <= 1) return rs;
    const copy = rs.filter((_, idx) => idx !== i);
    copy[copy.length - 1] = { ...copy[copy.length - 1], openEnded: true, to: "" };
    return copy;
  });

  const buildSlabs = () => {
    let from = 0;
    return rows.map((r) => {
      const to = r.openEnded ? null : Number(r.to || 0);
      const slab = { from, to, rate: fromPct(r.ratePct) };
      if (to != null) from = to + 0.01;
      return slab;
    });
  };

  const save = async () => {
    setError("");
    setBusy(true);
    try {
      const slabs = buildSlabs();
      if (plan) await dispatch({ type:"UPDATE_INCENTIVE_PLAN", id: plan.id, payload:{ name, slabs } });
      else await dispatch({ type:"ADD_INCENTIVE_PLAN", payload:{ name, slabs } });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save this plan — please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={plan ? `Edit ${plan.name}` : "New incentive plan"} onClose={onClose}>
      <div className="field"><label>Plan name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Standard Sales Slabs" /></div>
      <table className="agw-table" style={{ marginTop:10 }}>
        <thead><tr><th>Up to (QAR)</th><th>Rate</th><th></th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>{r.openEnded ? <span style={{ color:"var(--ink-soft)" }}>and above</span> : <input type="number" value={r.to} onChange={e=>updateRow(i, { to:e.target.value })} style={{ width:110 }} />}</td>
              <td><input type="number" value={r.ratePct} onChange={e=>updateRow(i, { ratePct:e.target.value })} style={{ width:80 }} />%</td>
              <td>{rows.length > 1 && <button className="btn btn-ghost btn-sm" onClick={()=>removeRow(i)}><X size={13}/></button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn btn-sm" style={{ marginTop:8 }} onClick={addRow}>+ Add slab</button>
      {error && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:8 }}>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!name.trim() || busy} onClick={save}>{busy ? "Saving…" : "Save plan"}</button>
      </div>
    </Modal>
  );
}

// Embedded in the Quotation detail modal — fetched on demand per quotation rather than through
// the global store (there's no "all incentive lines for every quotation" list to filter client
// side without either loading everyone's lines or re-fetching on every quotation open; this is
// the one-off per-entity fetch pattern already used elsewhere in this file). Renders nothing at
// all while there's no incentive line yet, so a quotation with no payment recorded against it
// yet shows no incentive section — no noise for the common case.
function QuotationIncentivePanel({ quotationId }) {
  const [lines, setLines] = useState(null); // null = loading
  useEffect(() => {
    let active = true;
    api.incentives.byQuotation(quotationId).then((rows) => { if (active) setLines(rows); }).catch(() => { if (active) setLines([]); });
    return () => { active = false; };
  }, [quotationId]);

  if (!lines || lines.length === 0) return null;
  return (
    <div className="agw-card" style={{ padding:"10px 12px", marginBottom:10 }}>
      <strong style={{ fontSize:12.5 }}><Coins size={13} style={{verticalAlign:-2, marginRight:4}}/>Sales incentive</strong>
      <table className="agw-table" style={{ marginTop:6 }}>
        <thead><tr><th>Salesperson</th><th>Collected (PF)</th><th>Rate</th><th>Incentive</th><th>Status</th></tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id}>
              <td>{l.salesperson_name}</td>
              <td className="mono">{money(l.base_amount)}</td>
              <td className="mono">{(Number(l.rate) * 100).toFixed(1)}%</td>
              <td className="mono">{money(l.final_amount)}</td>
              <td>
                <Stamp tone={incentiveStatusTone(l.status)}>{INCENTIVE_STATUS_LABEL[l.status]}</Stamp>
                {l.refund_flagged_at && <AlertTriangle size={12} style={{ marginLeft:6, color:"var(--danger)", verticalAlign:-1 }} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* HR                                                                       */
/* ---------------------------------------------------------------------- */

// Matches the company's monthly payroll-attendance sheet. "Friday" isn't in this list — it's
// never stored as an attendance row, only derived from the date wherever the grid is shown.
const ATTENDANCE_STATUSES = ["Present","Sick Leave","Annual Leave","Lay Off","Half Day","Absent"];
const ATTENDANCE_CODE = { Present:"P", "Sick Leave":"SL", "Annual Leave":"AL", "Lay Off":"LF", "Half Day":"HF", Absent:"A", Friday:"F" };
// "Leave" here (as opposed to "Sick Leave"/"Annual Leave") isn't an attendance status at all — it's
// the display-only override label used where an approved leave_requests row takes priority over
// whatever's marked in attendance for today (see onLeaveToday call sites).
const attendanceTone = (status) => status === "Present" ? "success" : status === "Absent" ? "danger" : status === "Half Day" ? "warning" : status === "Sick Leave" ? "info" : status === "Annual Leave" ? "gold" : status === "Lay Off" ? "neutral" : status === "Leave" ? "info" : "neutral";
// Full cell colour-coding for the Attendance grid, like an Excel conditional-formatting legend —
// one background/foreground pair per status, reusing the app's existing tone palette.
const ATTENDANCE_BG = { Present:"var(--success-tint)", "Sick Leave":"var(--info-tint)", "Annual Leave":"var(--gold-tint)", "Lay Off":"#F0EEE7", "Half Day":"var(--warning-tint)", Absent:"var(--danger-tint)", Friday:"var(--page)" };
const ATTENDANCE_FG = { Present:"var(--success)", "Sick Leave":"var(--info)", "Annual Leave":"var(--gold)", "Lay Off":"var(--ink-soft)", "Half Day":"var(--warning)", Absent:"var(--danger)", Friday:"var(--ink-soft)" };

function HrPage({ state, dispatch, role, userId, glassTheme }) {
  const isAdmin = ADMIN_LIKE.includes(role) || role === "hr";
  // Salary/payroll is admin_like only — deliberately excludes "hr", unlike isAdmin above. See
  // src/routes/hr.routes.js's /salary and /payroll routes, gated the same way server-side.
  const isAdminLikeRole = ADMIN_LIKE.includes(role);
  const [tab, setTab] = useState(isAdmin ? "team" : "me");
  const [teamView, setTeamView] = useState("table");
  const [teamCategory, setTeamCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [docsFor, setDocsFor] = useState(null);
  const [leaveFor, setLeaveFor] = useState(null);
  const [attendanceFor, setAttendanceFor] = useState(null);
  const [punchFor, setPunchFor] = useState(null);
  const [viewCardFor, setViewCardFor] = useState(null);
  const [editHrFor, setEditHrFor] = useState(null);
  const [removeUserFor, setRemoveUserFor] = useState(null);

  const me = state.employees.find(e => e.id === userId);
  const today = daysFromNow(0);
  const onLeaveToday = (e) => state.leaveRequests.some(r => r.employeeId === e.id && r.status === "Approved" && r.startDate <= today && r.endDate >= today);
  const todayStatusOf = (e) => e.attendance.find(a => a.date === today)?.status || "Present";
  const onVacationToday = (e) => !onLeaveToday(e) && todayStatusOf(e) === "Annual Leave";

  // The live Team list (and everything derived from it below) excludes resigned/deactivated staff
  // and any login explicitly unticked from "List in Employee directory" (Users & Roles) — resigned
  // people belong in HR's separate Resigned tab, not mixed into the active roster.
  const liveEmployees = state.employees.filter(e => e.active !== false && e.listAsEmployee !== false);
  const filtered = liveEmployees.filter(e => {
    if (teamCategory !== "All" && (e.category || "Staff") !== teamCategory) return false;
    const haystack = [e.name, e.dept, e.designation].filter(Boolean).join(" ").toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });
  const pg = usePagination(filtered);

  const pendingCount = state.leaveRequests.filter(r => r.status === "Pending").length;
  const myPendingCount = state.leaveRequests.filter(r => r.status === "Pending" && r.employeeId === userId).length;
  const pendingPunchCount = state.punchRequests.filter(r => r.status === "Pending").length;
  const myPendingPunchCount = state.punchRequests.filter(r => r.status === "Pending" && r.employeeId === userId).length;
  const onLeaveCount = liveEmployees.filter(onLeaveToday).length;
  const onVacationCount = liveEmployees.filter(onVacationToday).length;
  const expiringDocsCount = liveEmployees.flatMap(e=>e.docs).filter(d => docState(d.expiry).label !== "Valid").length;

  return (
    <div className={`hr-page${glassTheme ? " theme-glass-page" : ""}`}>
      {viewCardFor ? (
        // Same page-swap pattern as CustomersPage -> CustomerDetailModal: opening a profile
        // replaces the list in place, never stacks a modal over whatever's already open.
        <EmployeeDetailPage e={viewCardFor} state={state} dispatch={dispatch} isAdmin={isAdmin} isAdminLikeRole={isAdminLikeRole} userId={userId}
          onBack={()=>setViewCardFor(null)} onRemoved={()=>setViewCardFor(null)} />
      ) : (<>
      {isAdmin && (
        <div className="agw-grid" style={{ gridTemplateColumns: "repeat(5,1fr)", marginBottom: 18 }}>
          <div className="agw-card"><div className="kpi-label">Team members</div><div className="kpi-value disp">{liveEmployees.length}</div></div>
          <div className="agw-card"><div className="kpi-label">On leave today</div><div className="kpi-value disp">{onLeaveCount}</div></div>
          <div className="agw-card"><div className="kpi-label">On annual leave today</div><div className="kpi-value disp">{onVacationCount}</div></div>
          <div className="agw-card"><div className="kpi-label">Pending leave requests</div><div className="kpi-value disp">{pendingCount}</div></div>
          <div className="agw-card"><div className="kpi-label">Documents expiring</div><div className="kpi-value disp">{expiringDocsCount}</div></div>
        </div>
      )}

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
          <button className={`tab ${tab==="me"?"active":""}`} onClick={()=>setTab("me")}>Profile</button>
          {isAdmin && <button className={`tab ${tab==="team"?"active":""}`} onClick={()=>setTab("team")}>Team</button>}
          {isAdmin && <button className={`tab ${tab==="attendance"?"active":""}`} onClick={()=>setTab("attendance")}>Attendance</button>}
          {isAdminLikeRole && <button className={`tab ${tab==="payroll"?"active":""}`} onClick={()=>setTab("payroll")}>Payroll</button>}
          {isAdminLikeRole && <button className={`tab ${tab==="resigned"?"active":""}`} onClick={()=>setTab("resigned")}>Resigned</button>}
          <button className={`tab ${tab==="leave"?"active":""}`} onClick={()=>setTab("leave")}>
            {isAdmin ? "Leave requests" : "My leave requests"}
            {(isAdmin ? pendingCount : myPendingCount) > 0 && <span className="agw-nav-badge" style={{marginLeft:6}}>{isAdmin ? pendingCount : myPendingCount}</span>}
          </button>
          <button className={`tab ${tab==="punch"?"active":""}`} onClick={()=>setTab("punch")}>
            {isAdmin ? "Punch requests" : "My punch requests"}
            {(isAdmin ? pendingPunchCount : myPendingPunchCount) > 0 && <span className="agw-nav-badge" style={{marginLeft:6}}>{isAdmin ? pendingPunchCount : myPendingPunchCount}</span>}
          </button>
        </div>
      </div>

      {tab === "team" && (
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:10 }}>
          <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
            <button className={`tab ${teamCategory==="All"?"active":""}`} onClick={()=>setTeamCategory("All")}>All</button>
            <button className={`tab ${teamCategory==="Staff"?"active":""}`} onClick={()=>setTeamCategory("Staff")}>Staff</button>
            <button className={`tab ${teamCategory==="Management"?"active":""}`} onClick={()=>setTeamCategory("Management")}>Management</button>
            <button className={`tab ${teamCategory==="Guest"?"active":""}`} onClick={()=>setTeamCategory("Guest")}>Guest</button>
          </div>
          <div style={{ display:"flex", gap:8, alignItems:"center" }}>
            <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
              <button className={`tab ${teamView==="table"?"active":""}`} onClick={()=>setTeamView("table")}>Table</button>
              <button className={`tab ${teamView==="card"?"active":""}`} onClick={()=>setTeamView("card")}>Card</button>
            </div>
            <button className="btn btn-sm" onClick={()=>setAttendanceFor(liveEmployees[0]?.id)}><CalendarClock size={13}/> Mark attendance</button>
            <div style={{ position:"relative", maxWidth: 260 }}>
              <Search size={15} style={{ position:"absolute", left:12, top:9, color:"var(--ink-soft)" }} />
              <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search team"
                style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"7px 12px 7px 34px", fontSize:13, background:"var(--surface)" }} />
            </div>
            <button className="btn btn-sm" onClick={()=>exportCSV("team.csv",
              ["Employee ID","Name","Category","Department","Designation","Nationality","Join Date","Date of Birth","Status","Leave Balance"],
              filtered.map(e=>[e.empCode||"", e.name, e.category||"Staff", e.dept, e.designation||"", e.nationality||"", e.joined||"", e.dateOfBirth||"", e.active===false?"Deactivated":"Active", e.leaveBalance ?? 21]))}>
              <Download size={13}/> Export
            </button>
          </div>
        </div>
      )}

      {tab === "me" && me && (
        <EmployeeDetailPage e={me} state={state} dispatch={dispatch} isAdmin={isAdmin} isAdminLikeRole={isAdminLikeRole} userId={userId} />
      )}

      {tab === "team" && teamView === "table" && (
        <div>
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {pg.pageRows.map((e, i) => {
              const status = onLeaveToday(e) ? "Leave" : todayStatusOf(e);
              const flagged = e.docs.filter(d => docState(d.expiry).label !== "Valid").length;
              return (
                <div key={e.id} className="agw-card row-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
                  <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
                  {e.photoUrl ? <img src={e.photoUrl} alt={e.name} style={{width:32,height:32,borderRadius:"50%",objectFit:"cover",flexShrink:0}} /> : <span className="avatar" style={{width:32,height:32,flexShrink:0}}>{e.initials}</span>}
                  <div style={{ flex:"1 1 220px", minWidth:0 }}>
                    <div style={{ fontSize:13.5, fontWeight:500 }}>{e.name}</div>
                    <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>
                      {[e.dept, e.designation, e.joined && `Joined ${fmtDate(e.joined)}`, e.dateOfBirth && `DOB ${fmtDate(e.dateOfBirth)}`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <Stamp tone={e.category==="Management" ? "gold" : e.category==="Guest" ? "info" : "neutral"}>{e.category||"Staff"}</Stamp>
                  <Stamp tone={attendanceTone(status)}>{status}</Stamp>
                  <span style={{ fontSize:12, color:"var(--ink-soft)", whiteSpace:"nowrap" }}>{e.leaveBalance} leave</span>
                  {flagged > 0 ? <Stamp tone="warning">{flagged} flagged</Stamp> : <Stamp tone="success">Clear</Stamp>}
                  {/* Icon-only action cluster, pinned to the right — no stacked text labels, no grid cell to misalign. */}
                  <span style={{ display:"inline-flex", gap:2, marginLeft:"auto", flexShrink:0 }} onClick={ev=>ev.stopPropagation()}>
                    <button className="btn btn-sm btn-ghost" title="View profile" aria-label="View profile" onClick={()=>setViewCardFor(e)}><Eye size={13}/></button>
                    <button className="btn btn-sm btn-ghost" title="Documents" aria-label="Documents" onClick={()=>setDocsFor(e)}><Files size={13}/></button>
                    <button className="btn btn-sm btn-ghost" title="Leave" aria-label="Leave" onClick={()=>setLeaveFor(e)}><Clock size={13}/></button>
                    {isAdmin && <button className="btn btn-sm btn-ghost" title="Attendance" aria-label="Attendance" onClick={()=>setAttendanceFor(e.id)}><CalendarClock size={13}/></button>}
                    {isAdmin && <button className="btn btn-sm btn-ghost" title="Edit" aria-label="Edit" onClick={()=>setEditHrFor(e)}><Pencil size={13}/></button>}
                    {isAdmin && e.id!==userId && <button className="btn btn-sm btn-ghost" title="Remove" aria-label="Remove" style={{color:"var(--danger)"}} onClick={()=>setRemoveUserFor(e)}><Trash2 size={13}/></button>}
                  </span>
                </div>
              );
            })}
            {filtered.length === 0 && <Empty icon={Search} text="No team members match that search." />}
          </div>
          <PaginationBar {...pg} />
        </div>
      )}

      {tab === "team" && teamView === "card" && (
        <div>
        <div className="agw-grid" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
          {pg.pageRows.map(e => (
            <EmployeeHrCard key={e.id} e={e} state={state} dispatch={dispatch} isAdmin={isAdmin} userId={userId}
              onOpenDocs={()=>setDocsFor(e)} onOpenLeave={()=>setLeaveFor(e)} onMarkAttendance={()=>setAttendanceFor(e.id)} onRequestPunch={()=>setPunchFor(e)}
              onEditHr={isAdmin ? ()=>setEditHrFor(e) : null} onRemoveUser={isAdmin && e.id!==userId ? ()=>setRemoveUserFor(e) : null} onViewProfile={()=>setViewCardFor(e)} />
          ))}
          {filtered.length === 0 && <Empty icon={Search} text="No team members match that search." />}
        </div>
        <PaginationBar {...pg} />
        </div>
      )}

      {tab === "leave" && <LeaveRequestsTable state={state} dispatch={dispatch} isAdmin={isAdmin} userId={userId} />}

      {tab === "punch" && <PunchRequestsTable state={state} dispatch={dispatch} isAdmin={isAdmin} userId={userId} />}

      {tab === "attendance" && isAdmin && <AttendanceGridPage state={state} dispatch={dispatch} />}

      {tab === "payroll" && isAdminLikeRole && <PayrollPage state={state} />}

      {tab === "resigned" && isAdminLikeRole && <ResignedEmployeesPage />}

      {docsFor && <StaffDocsModal employee={docsFor} dispatch={dispatch} onClose={()=>setDocsFor(null)} />}
      {leaveFor && <LeaveRequestModal employee={leaveFor} dispatch={dispatch} onClose={()=>setLeaveFor(null)} />}
      {attendanceFor && <MarkAttendanceModal employees={liveEmployees} initialEmployeeId={attendanceFor} dispatch={dispatch} onClose={()=>setAttendanceFor(null)} />}
      {punchFor && <PunchRequestModal employee={punchFor} state={state} dispatch={dispatch} onClose={()=>setPunchFor(null)} />}
      {editHrFor && <EditHrDetailsModal employee={editHrFor} dispatch={dispatch} onClose={()=>setEditHrFor(null)} />}
      {removeUserFor && (
        <ConfirmModal title={`Remove ${removeUserFor.name}?`}
          body="This permanently deletes the user account. Consider Deactivate (in Users & Roles) instead if you might need this account again."
          onConfirm={()=>{ dispatch({type:"DELETE_USER", id:removeUserFor.id}); setRemoveUserFor(null); setViewCardFor(null); }}
          onClose={()=>setRemoveUserFor(null)} />
      )}
      </>)}
    </div>
  );
}

function EditHrDetailsModal({ employee: e, dispatch, onClose }) {
  const passportDoc = e.docs.find(d => d.type === "Passport");
  const qidDoc = e.docs.find(d => d.type === "QID");
  const visaDoc = e.docs.find(d => d.type === "Visa");
  const [form, setForm] = useState({
    designation: e.designation || "", dept: e.dept || "", category: e.category || "Staff",
    joinedDate: (e.joined || "").slice(0,10), dateOfBirth: (e.dateOfBirth || "").slice(0,10),
    nationality: e.nationality || "", empCode: e.empCode || "",
    qidType: e.qidType || "", mobileN: e.mobileN || "", mobileP: e.mobileP || "", mobileC: e.mobileC || "",
    passportNo: passportDoc?.number || "", passportExpiry: (passportDoc?.expiry || "").slice(0,10),
    qidNo: qidDoc?.number || "", qidExpiry: (qidDoc?.expiry || "").slice(0,10),
    visaNo: visaDoc?.number || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Passport/QID/Visa live in staff_docs (type/number/expiry), not on the user row itself — same
  // vault the "Documents" modal manages — so saving here upserts those rows instead of just
  // PATCHing users. Left blank (both number and expiry), a doc type is skipped rather than
  // creating an empty placeholder row.
  const upsertDoc = async (type, existing, number, expiry) => {
    const hasValue = (number && number.trim()) || (expiry && expiry.trim());
    if (!hasValue) return;
    if (existing) {
      if (existing.number !== number || (existing.expiry || "").slice(0,10) !== expiry) {
        await dispatch({ type:"UPDATE_EMPLOYEE_DOC", employeeId:e.id, docId:existing.id, payload:{ type, number, expiry, cloudLink: existing.cloudLink || "" } });
      }
    } else {
      await dispatch({ type:"ADD_EMPLOYEE_DOC", employeeId:e.id, doc:{ type, number, expiry, cloudLink:"" } });
    }
  };

  const save = async () => {
    setSaving(true); setError("");
    try {
      const { passportNo, passportExpiry, qidNo, qidExpiry, visaNo, ...userFields } = form;
      await dispatch({ type:"UPDATE_USER", id:e.id, payload:userFields });
      await upsertDoc("Passport", passportDoc, passportNo, passportExpiry);
      await upsertDoc("QID", qidDoc, qidNo, qidExpiry);
      await upsertDoc("Visa", visaDoc, visaNo, "");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Edit HR details — ${e.name}`} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Designation (job title)</label><input value={form.designation} onChange={ev=>setForm({...form,designation:ev.target.value})} /></div>
        <div className="field"><label>Department</label><input value={form.dept} onChange={ev=>setForm({...form,dept:ev.target.value})} /></div>
      </div>
      <div className="field">
        <label>Category</label>
        <select value={form.category} onChange={ev=>setForm({...form,category:ev.target.value})}>
          <option value="Staff">Staff</option>
          <option value="Management">Management</option>
          <option value="Guest">Guest</option>
        </select>
      </div>
      <div className="row2">
        <div className="field"><label>Join date</label><input type="date" value={form.joinedDate} onChange={ev=>setForm({...form,joinedDate:ev.target.value})} /></div>
        <div className="field"><label>Date of birth</label><input type="date" value={form.dateOfBirth} onChange={ev=>setForm({...form,dateOfBirth:ev.target.value})} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Nationality</label><input value={form.nationality} onChange={ev=>setForm({...form,nationality:ev.target.value})} /></div>
        <div className="field"><label>Employee ID</label><input value={form.empCode} onChange={ev=>setForm({...form,empCode:ev.target.value})} placeholder="e.g. AGBS021" /></div>
      </div>
      <div className="field"><label>QID type</label><input value={form.qidType} onChange={ev=>setForm({...form,qidType:ev.target.value})} placeholder="e.g. Personal, AGBS, ABM" /></div>
      <div className="row3">
        <div className="field"><label>N Mobile</label><input value={form.mobileN} onChange={ev=>setForm({...form,mobileN:ev.target.value})} /></div>
        <div className="field"><label>P Mobile</label><input value={form.mobileP} onChange={ev=>setForm({...form,mobileP:ev.target.value})} /></div>
        <div className="field"><label>C Mobile</label><input value={form.mobileC} onChange={ev=>setForm({...form,mobileC:ev.target.value})} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Passport number</label><input value={form.passportNo} onChange={ev=>setForm({...form,passportNo:ev.target.value})} /></div>
        <div className="field"><label>Passport expiry</label><input type="date" value={form.passportExpiry} onChange={ev=>setForm({...form,passportExpiry:ev.target.value})} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>QID number</label><input value={form.qidNo} onChange={ev=>setForm({...form,qidNo:ev.target.value})} /></div>
        <div className="field"><label>QID expiry</label><input type="date" value={form.qidExpiry} onChange={ev=>setForm({...form,qidExpiry:ev.target.value})} /></div>
      </div>
      <div className="field"><label>Visa number</label><input value={form.visaNo} onChange={ev=>setForm({...form,visaNo:ev.target.value})} /></div>
      {error && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
      </div>
    </Modal>
  );
}

const WORKFLOW_STAGES = [
  { icon: Users, label: "Lead", desc: "A new prospect comes in — from a campaign, referral, or website enquiry." },
  { icon: Handshake, label: "Deal", desc: "The lead is qualified and converted into a deal, ready for a quotation." },
  { icon: FileText, label: "Quotation", desc: "A price quote is built and sent to the customer for approval." },
  { icon: ShoppingCart, label: "Sales Order", desc: "Once approved, the quotation becomes a confirmed sales order." },
  { icon: Receipt, label: "Invoice", desc: "The customer is billed against the sales order." },
  { icon: ClipboardList, label: "Job Card", desc: "Operations picks up the work and tracks it through to completion." },
];

// Step-by-step guides shown as a numbered list under "Tutorials" — plain data so a new one is
// just another entry here, not a new component.
const QUOTATION_TUTORIAL_STEPS = [
  { title: "Start the quotation", desc: "From an open Deal, click \"Create quotation\" — customer and service come pre-filled from the deal. Every quotation must start from an existing Deal now — there's no standalone \"New quotation\" anymore." },
  { title: "Pick the primary service", desc: "Choosing a service auto-loads that service's saved template (Quotation Templates), with its usual line items, terms, notes and bank details already filled in — edit anything that doesn't fit this particular job." },
  { title: "Check the line items", desc: "Each item has a Category/stage, a Qty, Rate and Discount %. Group items under the category label they belong to (e.g. everything under \"Government Fee\") — the quotation totals Government Fee and Professional Fee separately based on that grouping, so a line sitting in the wrong category throws the split off even though the grand total stays correct." },
  { title: "Assign the sales person (Admin only)", desc: "Admins see a \"Sales person\" dropdown when building a quotation, letting them attribute it to a different rep instead of always themselves or the deal's owner." },
  { title: "Fill in the rest", desc: "Subject, Notes, Terms & Conditions, an overall discount if one applies, and a bank details or footer note override if this quotation needs something non-standard." },
  { title: "Save it", desc: "Adding any discount (a line's or the overall one) routes the quotation to Pending Manager Approval automatically. No discount at all saves it as a plain Draft." },
  { title: "Edit it later if needed", desc: "Draft and Pending Manager Approval quotations stay editable — use the Edit (pencil) action in the Quotations list, or open the quotation and use Visual edit under its PDF preview tab." },
  { title: "Send it", desc: "Open the quotation and click \"Submit for approval\" or \"Send to client\" (whichever applies to your role and whether it has a discount), or \"Download PDF\" any time to see exactly what the client will receive." },
  { title: "Track what happens next", desc: "Status moves Draft → Sent → Client Accepted → Approved (or Rejected / Under Negotiation along the way). Once accepted, Accounts converts it into a Sales Order." },
];

// Common Standard Operating Procedure for onboarding an accepted client — applies to every
// service line (Step 6 is the one exception, Growth Partner Program only). Sourced from
// Client_Onboarding_SOP_3.docx.
const CLIENT_ONBOARDING_SOP_STEPS = [
  { step: "1. Client Accepted", role: "Sales Person", action: "Update the client status to “Client Accepted” after the client confirms the service." },
  { step: "2. Payment Status Update", role: "Accountant/Admin + CRO", action: "Verify and update payment status in the CRM. Confirm whether payment is pending, partial, or received." },
  { step: "3. Sales Order", role: "Accountant/Admin", action: "Create the Sales Order based on the approved quotation/service." },
  { step: "4. Record Payment", role: "Accountant/Admin", action: "Record the received payment accurately in the SMART CRM/Zoho." },
  { step: "5. Create Customer in Zoho Books", role: "Accountant/Admin", action: "Create or verify the customer record in Zoho with correct company and contact details." },
  { step: "6. Create Subscription *", role: "Accountant/Admin", action: "Create the recurring Subscription in Zoho, linking the correct plan and billing cycle. Applies to Growth Partner Program clients only — skip for other services." },
  { step: "7. Create Receipt", role: "Accountant/Admin", action: "Create and issue the official receipt against the recorded payment." },
  { step: "8. Create Job", role: "Accountant/Admin", action: "Create the job/task in the relevant CRM/Zoho workflow and assign the required internal action." },
  { step: "9. Documentation", role: "CRO", action: "Collect the required client documents and ensure all files are complete and properly named." },
  { step: "10. Documentation File", role: "CRO", action: "Maintain the client file containing quotation, client form, agreement, coupon details and supporting documents." },
  { step: "11. Thank-You Email", role: "Admin + CRO", action: "Once the signed agreement is on file and the receipt is issued, Admin and CRO jointly send a thank-you email to the client acknowledging their onboarding." },
  { step: "12. Onboarding Completed", role: "Admin + CRO", action: "Confirm payment, CRM records, Zoho customer, receipt, job and documentation are completed. Mark onboarding as completed." },
  { step: "13. Next-Step Follow-Up", role: "CRO", action: "After onboarding, CRO follows up with the client, coordinates the next operational step and keeps the client informed until the service progresses." },
];

const CLIENT_ONBOARDING_DOCS = [
  "Quotation / approved quotation",
  "Client information / client onboarding form",
  "Signed agreement / service agreement",
  "Coupon or promotion details, where applicable",
  "Payment confirmation / payment record",
  "Receipt",
  "Company and contact supporting documents, as applicable",
  "Subscription/plan agreement details (Growth Partner Program clients only)",
  "Any additional documents required for the specific service",
];

const CLIENT_ONBOARDING_ROLES = [
  { role: "Sales Person", responsibility: "Client acceptance, confirmation of service, and handover to Accountant/Admin and CRO." },
  { role: "Accountant/Admin", responsibility: "Payment status, Sales Order, payment recording, Zoho Books customer creation, subscription creation (Growth Partner Program clients), receipt creation and job creation." },
  { role: "CRO", responsibility: "Documentation, client file completion, coordination, communication and next-step follow-up." },
  { role: "Admin + CRO", responsibility: "Send the client a thank-you email once the signed agreement and receipt are confirmed; final onboarding verification and confirmation that the client is fully onboarded." },
];

const CLIENT_ONBOARDING_CHECKLIST = [
  "Client status changed to Client Accepted",
  "Payment status updated",
  "Sales Order created",
  "Payment recorded in CRM/Zoho",
  "Customer created/verified in Zoho",
  "Subscription created in Zoho (Growth Partner Program clients only)",
  "Receipt created and issued",
  "Job/task created and assigned",
  "Quotation filed",
  "Client form filed",
  "Agreement filed",
  "Coupon/promotion details filed, if applicable",
  "Supporting documents filed",
  "Thank-you email sent to client (after signature & receipt confirmed)",
  "Client onboarding marked Completed",
  "CRO assigned for next-step follow-up",
];

/** Basic "how it works" guide for HR — a graphical Lead-to-Job-Card workflow, plus step-by-step
 * tutorials, so new staff can understand the pipeline and specific tasks at a glance. More
 * sections/articles get added here later. */
// One entry per section below — the index card links here, and each section carries the matching
// id so a new guide only needs a new entry here plus an id on its card, nothing else to keep in sync.
const KB_SECTIONS = [
  { id: "kb-workflow", label: "The core workflow: Lead → Job Card" },
  { id: "kb-quotation-tutorial", label: "Tutorial: How to make a quotation" },
  { id: "kb-onboarding-sop", label: "SOP: Client Onboarding Process" },
];

// Smart Slide is a separate hosted tool (slides.gatewaysmart.com), not part of this app — a small
// modal with both links and the login instructions, rather than a full app page/route, since
// there's nothing to embed or authenticate into here.
function SmartSlideModal({ onClose }) {
  return (
    <Modal title="Smart Slide" sub="Slide viewer and slide management, hosted separately at slides.gatewaysmart.com — both open in a new tab." onClose={onClose} width={460}>
      <div style={{ display:"flex", gap:10, flexWrap:"wrap", marginBottom:16 }}>
        <a href="https://slides.gatewaysmart.com/" target="_blank" rel="noopener noreferrer"
          className="btn btn-primary" style={{ textDecoration:"none" }}>
          <Presentation size={15}/> Open Smart Slide<ExternalLink size={13} style={{marginLeft:2}}/>
        </a>
        <a href="https://slides.gatewaysmart.com/admin.php" target="_blank" rel="noopener noreferrer"
          className="btn" style={{ textDecoration:"none" }}>
          <SettingsIcon size={15}/> Slide Management (Admin)<ExternalLink size={13} style={{marginLeft:2}}/>
        </a>
      </div>
      <div className="side-note" style={{ marginTop:0, display:"flex", gap:8, alignItems:"flex-start" }}>
        <KeyRound size={14} style={{ flexShrink:0, marginTop:1 }} />
        <div>
          <strong style={{ color:"var(--ink)" }}>Logging in to Slide Management:</strong> the one-time
          passcode (OTP) is sent to the admin, not to you directly — request access from the admin and
          they'll pass you the code to complete sign-in.
        </div>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* ACTIVITY FINDER                                                         */
/* ---------------------------------------------------------------------- */

const ACTIVITY_STOP_WORDS = new Set(["related","relating","relevant","activity","activities","business","the","and","of","for","a","an","in","with","to"]);

// Everyday ways to describe a client's business, mapped to the wording the official list uses. Each
// entry widens one search word, so "food" also finds "restaurant", "dates" or "honey" without the
// salesperson having to guess the exact phrasing.
const ACTIVITY_SYNONYMS = {
  food: ["restaurant","cafe","catering","bakery","grocer","beverage","drink","meal","dessert","confection","snack","nut","honey","date","coffee","tea","spice","juice","sugar","chocolate"],
  beverage: ["drink","juice","coffee","tea","water"],
  drink: ["beverage","juice","coffee","tea","water"],
  fashion: ["clothing","clothes","apparel","fabric","textile","footwear","jewelry","accessories","abaya"],
  clothing: ["clothes","apparel","fabric","textile","garment","wear"],
  clothes: ["clothing","apparel","fabric","textile"],
  electronics: ["electronic","electrical","computer","mobile","phone","radio","television","stereo","appliance"],
  phone: ["mobile","telecommunication"],
  mobile: ["phone","telecommunication"],
  software: ["programming","web","digital","application"],
  computer: ["computers","software","technology"],
  health: ["medical","pharmaceutical","orthopaedic","beauty","cosmetic"],
  beauty: ["cosmetic","perfumery"],
  cosmetics: ["perfumery","beauty"],
  delivery: ["courier","parcel","storage","warehouse","logistics","packing"],
  logistics: ["storage","warehouse","packing","parcel","freight"],
  storage: ["warehouse","storages"],
  digital: ["online","internet","web","platform","software"],
  online: ["internet","digital","web"],
  design: ["creative","decoration","photograph"],
  it: ["computer","software","technology","web"],
  technology: ["software","digital","computer","artificial intelligence"],
  facility: ["cleaning","hospitality","plumbing","electrical","maintenance","housekeeping","pest","disinfection","air conditioning"],
  cleaning: ["clean","housekeeping","sanitation","disinfection","fumigation","sanitary"],
  plumbing: ["plumber","sanitary","pipe"],
  electrical: ["wiring","electric","electrician"],
  hospitality: ["hotel","guest","flat"],
  pest: ["fumigation","disinfection","rodent"],
  maintenance: ["repair","upkeep","servicing","facility"],
  ac: ["air conditioner","air conditioning","hvac","cooling"],
  aircon: ["air conditioner","air conditioning","hvac","cooling"],
};

const ACTIVITY_INTENTS = [
  { label: "Food & beverage", q: "food" },
  { label: "Fashion & clothing", q: "fashion" },
  { label: "Electronics & phones", q: "electronics" },
  { label: "Software & IT", q: "software" },
  { label: "Storage & logistics", q: "storage" },
  { label: "Facility, cleaning & maintenance", q: "facility" },
  { label: "Health & beauty", q: "health" },
  { label: "Online & digital", q: "online" },
  { label: "Design & creative", q: "design" },
];

const activityChipStyle = (active) => ({
  border: `1px solid ${active ? "var(--brand)" : "var(--hair)"}`,
  background: active ? "var(--brand-tint)" : "var(--surface)",
  color: active ? "var(--brand)" : "inherit",
  borderRadius: 999, padding: "5px 12px", fontSize: 12.5, cursor: "pointer", font: "inherit",
});

// Whole-word matching for short terms ("it" must not match "items"), word-start matching for
// longer ones so "date" still finds "dates" and "grocer" finds "grocery".
const activityTermRegex = (term) => new RegExp(term.length <= 3 ? `\\b${term}\\b` : `\\b${term}`);

// Every word typed has to match somewhere on the row (activity, category or note). Matches in the
// activity text rank above category-only matches, so "food" puts the food activities first.
// `list` narrows to one source list (e.g. "E-commerce" vs "Facility Management") before `category`
// narrows further within it — see the tab bar in ActivityFinderPage.
function searchActivities(items, rawQuery, category, list) {
  const tokens = rawQuery.toLowerCase().split(/[^a-z0-9]+/).filter(t => t && !ACTIVITY_STOP_WORDS.has(t));
  let pool = list ? items.filter(i => i.list === list) : items;
  if (category) pool = pool.filter(i => i.category === category);
  if (!tokens.length) return pool.map(item => ({ item, score: 0 }));

  const matches = [];
  for (const item of pool) {
    let score = 0;
    let matchedAll = true;
    for (const tok of tokens) {
      if (/^\d+$/.test(tok)) {
        if (item.code.startsWith(tok)) { score += 3; continue; }
        matchedAll = false; break;
      }
      const singular = tok.length > 4 && tok.endsWith("s") ? tok.slice(0, -1) : tok;
      const regexes = [...new Set([tok, singular, ...(ACTIVITY_SYNONYMS[tok] || ACTIVITY_SYNONYMS[singular] || [])])].map(activityTermRegex);
      const hit = (text) => regexes.some(r => r.test(text));
      if (hit(item._act)) score += 2;
      else if (hit(item._cat)) score += 1;
      else if (hit(item._note)) score += 0.5;
      else { matchedAll = false; break; }
    }
    if (matchedAll) matches.push({ item, score });
  }
  return matches.sort((a, b) => b.score - a.score || a.item.code.localeCompare(b.item.code));
}

// Cached across every ActivityTextInput on the page (and re-opens of the Business activities
// prompt) — it's the same small reference list ActivityFinderPage loads, no reason to refetch it
// per input or per prompt open.
let cachedActivityItems = null;

// A plain text field that doubles as a search-and-select against the same business-activity
// reference list Activity Finder uses (see searchActivities) — type any related word and pick a
// match, or just keep typing/pasting freehand if nothing in the list fits (the database only
// covers E-commerce and Facility Management activities right now; every other service's
// activities still have to come from the Ministry of Commerce website). Selecting a suggestion
// fills in its exact wording, same as typing it by hand would.
function ActivityTextInput({ value, onChange, autoFocus, placeholder, onKeyDown }) {
  const [items, setItems] = useState(cachedActivityItems);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (items) return;
    let alive = true;
    api.activities.list()
      .then(data => {
        if (!alive) return;
        const mapped = data.map(i => ({ ...i, _act: i.activity.toLowerCase(), _cat: i.category.toLowerCase(), _note: (i.note || "").toLowerCase() }));
        cachedActivityItems = mapped;
        setItems(mapped);
      })
      .catch(() => {}); // Search just quietly stays unavailable — the field is still a perfectly usable free-text input either way.
    return () => { alive = false; };
  }, [items]);

  useEffect(() => {
    const onDocMouseDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  const query = value.trim();
  const results = query && items ? searchActivities(items, query, null, null).slice(0, 8) : [];

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <input value={value} autoFocus={autoFocus} placeholder={placeholder} autoComplete="off"
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} onKeyDown={onKeyDown} />
      {open && query && (
        <div className="agw-card" style={{ position: "absolute", zIndex: 20, top: "100%", left: 0, right: 0, marginTop: 4, padding: 6, maxHeight: 220, overflowY: "auto", boxShadow: "0 8px 24px rgba(0,0,0,.12)" }}>
          {results.length > 0 ? results.map(({ item }) => (
            <div key={item.code} style={{ padding: "7px 8px", borderRadius: 6, cursor: "pointer" }}
              onMouseDown={e => { e.preventDefault(); onChange(item.activity); setOpen(false); }}>
              <div style={{ fontSize: 12.5 }}>{item.activity}</div>
              <div style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 1 }}>{item.code} · {item.category}</div>
            </div>
          )) : (
            <div style={{ padding: "8px", fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.5 }}>
              <AlertTriangle size={12} style={{verticalAlign:-2,marginRight:4}}/>
              No match in the database — check the Ministry of Commerce website for the exact wording and paste it here.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ActivityFinderPage({ glassTheme } = {}) {
  const [items, setItems] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  // Which source list is active ("" = All). Separate from `category`, which narrows within
  // whichever list(s) are in play — switching lists resets it, since a category from one list
  // (e.g. a Facility Management category) is meaningless while viewing another.
  const [list, setList] = useState("");
  const selectList = (l) => { setList(l); setCategory(""); };

  useEffect(() => {
    let alive = true;
    api.activities.list()
      .then(data => {
        if (!alive) return;
        setItems(data.map(i => ({ ...i, _act: i.activity.toLowerCase(), _cat: i.category.toLowerCase(), _note: (i.note || "").toLowerCase() })));
      })
      .catch(err => { if (alive) setLoadError(err.message || "Could not load the activity list"); });
    return () => { alive = false; };
  }, []);

  const lists = useMemo(() => items ? [...new Set(items.map(i => i.list))] : [], [items]);
  const categories = useMemo(() => {
    if (!items) return [];
    const pool = list ? items.filter(i => i.list === list) : items;
    return [...new Set(pool.map(i => i.category))].sort();
  }, [items, list]);
  const poolTotal = useMemo(() => items ? (list ? items.filter(i => i.list === list).length : items.length) : 0, [items, list]);
  const results = useMemo(() => items ? searchActivities(items, query, category, list) : [], [items, query, category, list]);
  const activeQuery = query.trim();

  const suggestions = useMemo(() => {
    if (!activeQuery) return [];
    const counts = {};
    results.forEach(r => { counts[r.item.category] = (counts[r.item.category] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6);
  }, [results, activeQuery]);

  const grouped = useMemo(() => {
    const groups = new Map();
    results.forEach(r => {
      if (!groups.has(r.item.category)) groups.set(r.item.category, []);
      groups.get(r.item.category).push(r.item);
    });
    return [...groups.entries()];
  }, [results]);

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      {items && lists.length > 1 && (
        <div className="tabbar">
          <button className={`tab ${!list?"active":""}`} onClick={()=>selectList("")}>All</button>
          {lists.map(l => (
            <button key={l} className={`tab ${list===l?"active":""}`} onClick={()=>selectList(l)}>{l}</button>
          ))}
        </div>
      )}
      <div className="agw-card" style={{ marginBottom: 14 }}>
        <div style={{ fontSize:13, color:"var(--ink-soft)", lineHeight:1.6, marginBottom:14 }}>
          Find the activity codes that fit a client's business. Describe what the business does in plain words, for example
          food, fashion or mobile phones, or search by a code.
        </div>
        <div style={{ position:"relative" }}>
          <Search size={16} style={{ position:"absolute", left:12, top:11, color:"var(--ink-soft)" }} />
          <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="e.g. food, fashion, mobile phones, storage, 472112"
            style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"9px 34px 9px 36px", fontSize:14, background:"var(--surface)" }} />
          {query && (
            <button type="button" onClick={()=>setQuery("")} aria-label="Clear search"
              style={{ position:"absolute", right:8, top:7, border:"none", background:"transparent", cursor:"pointer", color:"var(--ink-soft)", padding:4 }}>
              <X size={15} />
            </button>
          )}
        </div>
        <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:12 }}>
          {ACTIVITY_INTENTS.map(s => {
            const active = activeQuery.toLowerCase() === s.q;
            return <button key={s.q} type="button" onClick={()=>setQuery(active ? "" : s.q)} style={activityChipStyle(active)}>{s.label}</button>;
          })}
        </div>
      </div>

      {loadError && <div className="agw-card" style={{ color:"var(--danger)", marginBottom:14 }}>{loadError}</div>}
      {!items && !loadError && <div className="agw-card" style={{ color:"var(--ink-soft)", fontSize:13 }}>Loading activities…</div>}

      {items && (
        <>
          <div style={{ display:"flex", alignItems:"center", flexWrap:"wrap", gap:10, marginBottom:12 }}>
            <select value={category} onChange={e=>setCategory(e.target.value)}
              style={{ border:"1px solid var(--hair)", borderRadius:10, padding:"6px 10px", fontSize:13, background:"var(--surface)", maxWidth:320 }}>
              <option value="">All categories</option>
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <span style={{ fontSize:13, color:"var(--ink-soft)" }}>{results.length} of {poolTotal} activities</span>
            {(activeQuery || category) && (
              <button className="btn btn-sm btn-ghost" onClick={()=>{ setQuery(""); setCategory(""); }}>Clear</button>
            )}
          </div>

          {suggestions.length > 0 && (
            <div className="agw-card" style={{ marginBottom:14, padding:"12px 14px" }}>
              <div style={{ fontSize:11.5, fontWeight:600, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em", marginBottom:8 }}>
                Most relevant categories
              </div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
                {suggestions.map(([name, count]) => (
                  <button key={name} type="button" onClick={()=>setCategory(category === name ? "" : name)} style={activityChipStyle(category === name)}>
                    {name} <span style={{ opacity:.7 }}>· {count}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {grouped.length === 0 ? (
            <div className="agw-card" style={{ textAlign:"center", color:"var(--ink-soft)", fontSize:13, padding:"28px 16px" }}>
              No activities match "{activeQuery}". Try a broader word, such as "food" instead of "restaurant".
            </div>
          ) : grouped.map(([cat, rows]) => (
            <div key={cat} className="agw-card" style={{ marginBottom:12, padding:0, overflow:"hidden" }}>
              <div style={{ padding:"10px 14px", background:"var(--page)", borderBottom:"1px solid var(--hair)", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <strong style={{ fontSize:13.5 }}>{cat}</strong>
                <span style={{ fontSize:12, color:"var(--ink-soft)" }}>{rows.length}</span>
              </div>
              {rows.map((r, i) => (
                <div key={r.code} style={{ display:"grid", gridTemplateColumns:"84px 1fr", gap:12, padding:"10px 14px", borderTop: i ? "1px solid var(--hair)" : "none" }}>
                  <div className="mono" style={{ fontSize:13 }}>{r.code}</div>
                  <div>
                    <div style={{ fontSize:13.5 }}>{r.activity}</div>
                    {r.note && (
                      <div style={{ fontSize:12, color:"var(--ink-soft)", marginTop:4, lineHeight:1.5, background:"var(--gold-tint)", borderRadius:8, padding:"6px 8px" }}>
                        {r.note}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function KnowledgeBasePage({ glassTheme } = {}) {
  const goTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div className="agw-card" style={{ marginBottom: 18 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
          <BookOpen size={18} />
          <strong style={{ fontSize:15.5 }}>How to use SMART CRM</strong>
        </div>
        <div style={{ fontSize:13, color:"var(--ink-soft)", lineHeight:1.6, marginBottom:14 }}>
          A quick look at how work flows through the system, from the moment a lead comes in to the job card
          that closes it out. More guides will be added here over time.
        </div>
        <div style={{ fontSize:11.5, fontWeight:600, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em", marginBottom:6 }}>
          On this page
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:2 }}>
          {KB_SECTIONS.map((s, i) => (
            <button key={s.id} onClick={()=>goTo(s.id)}
              style={{ display:"flex", alignItems:"center", gap:8, textAlign:"left", padding:"6px 8px", border:"none",
                background:"transparent", borderRadius:8, cursor:"pointer", font:"inherit", fontSize:13, color:"var(--brand)" }}
              onMouseEnter={e=>e.currentTarget.style.background="var(--page)"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
              <span className="mono" style={{ fontSize:11, color:"var(--ink-soft)" }}>{i+1}</span>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="agw-card" style={{ marginBottom: 18 }} id="kb-workflow">
        <strong style={{ fontSize:14 }}>The core workflow: Lead → Job Card</strong>
        <div style={{ display:"flex", alignItems:"stretch", flexWrap:"wrap", gap:0, marginTop:16 }}>
          {WORKFLOW_STAGES.map((s, i) => (
            <React.Fragment key={s.label}>
              <div style={{ flex:"1 1 150px", minWidth:150, background:"var(--page)", borderRadius:10, padding:"14px 12px", textAlign:"center" }}>
                <div style={{ width:36, height:36, borderRadius:"50%", background:"var(--brand-tint)", color:"var(--brand)",
                  display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 8px" }}>
                  <s.icon size={17} />
                </div>
                <div style={{ fontWeight:600, fontSize:13 }}>{s.label}</div>
                <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:4, lineHeight:1.4 }}>{s.desc}</div>
              </div>
              {i < WORKFLOW_STAGES.length - 1 && (
                <div style={{ display:"flex", alignItems:"center", justifyContent:"center", flex:"0 0 28px", color:"var(--ink-soft)" }}>
                  <ArrowRight size={16} />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="agw-card" id="kb-quotation-tutorial">
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
          <ListChecks size={17} />
          <strong style={{ fontSize:14 }}>Tutorial: How to make a quotation</strong>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
          {QUOTATION_TUTORIAL_STEPS.map((s, i) => (
            <div key={s.title} style={{ display:"flex", gap:12 }}>
              <div style={{ width:26, height:26, borderRadius:"50%", background:"var(--brand)", color:"#fff",
                display:"flex", alignItems:"center", justifyContent:"center", fontSize:12.5, fontWeight:600, flexShrink:0 }}>
                {i + 1}
              </div>
              <div>
                <div style={{ fontWeight:600, fontSize:13 }}>{s.title}</div>
                <div style={{ fontSize:12.5, color:"var(--ink-soft)", marginTop:2, lineHeight:1.5 }}>{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="side-note" style={{ marginTop:16 }}>
          <AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>
          Government Fee quotations (the whole document, not just a line item) are for viewing and sharing as a
          PDF only — they're excluded from business volume/incentive calculations and never create a Sales
          Order, Invoice or Job Card.
        </div>
      </div>

      <div className="agw-card" style={{ marginTop:18 }} id="kb-onboarding-sop">
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
          <FileText size={17} />
          <strong style={{ fontSize:14.5 }}>SOP: Client Onboarding Process</strong>
        </div>
        <div style={{ fontSize:12.5, color:"var(--ink-soft)", lineHeight:1.6, marginBottom:14 }}>
          Common Standard Operating Procedure — applies to every service line, including the Growth Partner Program.
          <br/><strong>Purpose:</strong> ensure every accepted client is properly recorded, paid, documented, created in Zoho,
          assigned a job, and handed over for structured follow-up.
          <br/><strong>Scope:</strong> common to all services — a small number of steps apply only to a specific service, marked
          accordingly below, and should be skipped for other services.
        </div>

        <div style={{ fontWeight:600, fontSize:13, marginBottom:8 }}>1. Detailed Client Onboarding Procedure</div>
        <div style={{ overflowX:"auto", marginBottom:16 }}>
          <table className="agw-table">
            <thead><tr><th style={{width:170}}>Step</th><th style={{width:140}}>Responsible</th><th>Required Action</th></tr></thead>
            <tbody>
              {CLIENT_ONBOARDING_SOP_STEPS.map(s => (
                <tr key={s.step}>
                  <td style={{ fontWeight:500 }}>{s.step}</td>
                  <td style={{ fontSize:12.5, color:"var(--ink-soft)" }}>{s.role}</td>
                  <td style={{ fontSize:12.5 }}>{s.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginBottom:16 }}>
          * Step 6 (Create Subscription) applies only to Growth Partner Program clients. All other steps are identical across every service.
        </div>

        <div style={{ fontWeight:600, fontSize:13, marginBottom:8 }}>2. Required Client Documentation</div>
        <ul style={{ margin:"0 0 16px", paddingLeft:20, fontSize:12.5, lineHeight:1.9 }}>
          {CLIENT_ONBOARDING_DOCS.map(d => <li key={d}>{d}</li>)}
        </ul>

        <div style={{ fontWeight:600, fontSize:13, marginBottom:8 }}>3. Roles & Responsibilities</div>
        <div style={{ overflowX:"auto", marginBottom:16 }}>
          <table className="agw-table">
            <thead><tr><th style={{width:170}}>Role</th><th>Responsibility</th></tr></thead>
            <tbody>
              {CLIENT_ONBOARDING_ROLES.map(r => (
                <tr key={r.role}>
                  <td style={{ fontWeight:500 }}>{r.role}</td>
                  <td style={{ fontSize:12.5 }}>{r.responsibility}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ fontWeight:600, fontSize:13, marginBottom:8 }}>4. Onboarding Completion Checklist</div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(260px, 1fr))", gap:"4px 16px", marginBottom:16 }}>
          {CLIENT_ONBOARDING_CHECKLIST.map(c => (
            <div key={c} style={{ display:"flex", alignItems:"flex-start", gap:7, fontSize:12.5 }}>
              <span style={{ width:14, height:14, border:"1.5px solid var(--hair)", borderRadius:3, flexShrink:0, marginTop:2 }} />
              {c}
            </div>
          ))}
        </div>

        <div className="side-note">
          <AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>
          <strong>Control Rule:</strong> a client should not be marked as "Client Onboarded – Completed" until the required
          payment, CRM/Zoho records, receipt, job creation, documentation file and client thank-you email are completed.
          Once onboarding is completed, the CRO becomes responsible for continuous follow-up and coordination.
        </div>
      </div>
    </div>
  );
}

const daysInMonthJs = (year, month1to12) => new Date(year, month1to12, 0).getDate();
const monthLabel = (ym) => { const [y,m] = ym.split("-").map(Number); return new Date(y, m-1, 1).toLocaleString("en-US", { month:"long", year:"numeric" }); };
const shiftMonth = (ym, delta) => { const [y,m] = ym.split("-").map(Number); const d = new Date(y, m-1+delta, 1); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; };

// Replaces the old today-only "Mark attendance" report: a full employee-by-day grid matching the
// company's monthly payroll-attendance sheet, so HR can see and edit the whole month at once
// instead of one status pick at a time. See MarkAttendanceModal (now date-aware) for cell edits.
function AttendanceGridPage({ state, dispatch }) {
  const [month, setMonth] = useState(daysFromNow(0).slice(0,7));
  const [cellFor, setCellFor] = useState(null); // { employeeId, date }
  const [year, mon] = month.split("-").map(Number);
  const totalDays = daysInMonthJs(year, mon);
  const days = Array.from({ length: totalDays }, (_, i) => i+1);

  // Same live-roster rule as the Team list: no resigned staff, no logins unticked from the
  // Employee directory — see liveEmployees in HrPage.
  const liveEmployees = state.employees.filter(emp => emp.active !== false && emp.listAsEmployee !== false);
  const rows = liveEmployees.map(e => {
    const byDate = {};
    (e.attendance||[]).forEach(a => { byDate[a.date] = a.status; });
    const cells = days.map(d => {
      const date = `${month}-${String(d).padStart(2,"0")}`;
      const isFriday = new Date(year, mon-1, d).getDay() === 5;
      // Friday is a fixed day off — always wins over any record, since it can't be edited to
      // anything else (see the Friday lock in MarkAttendanceModal).
      const status = isFriday ? "Friday" : (byDate[date] || null);
      return { date, status };
    });
    const count = (s) => cells.filter(c=>c.status===s).length;
    return { e, cells, present: count("Present"), friday: count("Friday"), sickLeave: count("Sick Leave"),
      annualLeave: count("Annual Leave"), layOff: count("Lay Off"), halfDay: count("Half Day"), absent: count("Absent") };
  });

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14, flexWrap:"wrap", gap:10 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <button className="btn btn-sm btn-ghost" onClick={()=>setMonth(m=>shiftMonth(m,-1))}>‹</button>
          <strong style={{ fontSize:14, minWidth:140, textAlign:"center" }}>{monthLabel(month)}</strong>
          <button className="btn btn-sm btn-ghost" onClick={()=>setMonth(m=>shiftMonth(m,1))}>›</button>
        </div>
        <button className="btn btn-sm" onClick={()=>exportCSV(`attendance-${month}.csv`,
          ["Name", ...days.map(d=>String(d)), "Present","Friday","Sick Leave","Annual Leave","Lay Off","Half Day","Absent"],
          rows.map(r=>[r.e.name, ...r.cells.map(c=>c.status ? (ATTENDANCE_CODE[c.status]||c.status) : ""), r.present, r.friday, r.sickLeave, r.annualLeave, r.layOff, r.halfDay, r.absent]))}>
          <Download size={13}/> Export CSV
        </button>
      </div>

      <div className="agw-card" style={{ padding:0, overflowX:"auto" }}>
        <table className="agw-table" style={{ minWidth: 900, fontSize:11.5, borderCollapse:"collapse" }}>
          <thead>
            <tr>
              <th style={{ position:"sticky", left:0, background:"var(--surface)", minWidth:30, borderRight:"1px solid var(--hair)" }}>#</th>
              <th style={{ position:"sticky", left:30, background:"var(--surface)", minWidth:140, borderRight:"1px solid var(--hair)" }}>Employee</th>
              {days.map(d => <th key={d} style={{ textAlign:"center", padding:"4px 2px", borderRight:"1px solid var(--hair)" }}>{d}</th>)}
              <th style={{ borderRight:"1px solid var(--hair)" }}>P</th><th style={{ borderRight:"1px solid var(--hair)" }}>F</th>
              <th style={{ borderRight:"1px solid var(--hair)" }}>SL</th><th style={{ borderRight:"1px solid var(--hair)" }}>AL</th>
              <th style={{ borderRight:"1px solid var(--hair)" }}>LF</th><th style={{ borderRight:"1px solid var(--hair)" }}>HF</th><th>A</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.e.id}>
                <td className="mono" style={{ position:"sticky", left:0, background:"var(--surface)", fontSize:12, color:"var(--ink-soft)", borderRight:"1px solid var(--hair)" }}>{i + 1}</td>
                <td style={{ position:"sticky", left:30, background:"var(--surface)", display:"flex", alignItems:"center", gap:6, borderRight:"1px solid var(--hair)" }}>
                  <span className="avatar" style={{ width:20, height:20, fontSize:9.5 }}>{r.e.initials}</span>{r.e.name}
                </td>
                {r.cells.map(c => (
                  <td key={c.date} style={{ textAlign:"center", padding:"2px", borderRight:"1px solid var(--hair)",
                    background: c.status ? ATTENDANCE_BG[c.status] : undefined }}>
                    {c.status === "Friday" ? (
                      <span style={{ color:"var(--ink-soft)" }}>F</span>
                    ) : (
                      <button
                        onClick={()=>setCellFor({ employeeId:r.e.id, date:c.date })}
                        title={c.status || "Unmarked — click to set"}
                        style={{ border:"none", background:"transparent", cursor:"pointer", padding:"2px 4px", borderRadius:4, fontWeight:600,
                          color: c.status ? ATTENDANCE_FG[c.status] : "var(--hair)" }}>
                        {c.status ? (ATTENDANCE_CODE[c.status]||c.status) : "·"}
                      </button>
                    )}
                  </td>
                ))}
                <td className="mono" style={{ borderRight:"1px solid var(--hair)" }}>{r.present}</td>
                <td className="mono" style={{ borderRight:"1px solid var(--hair)" }}>{r.friday}</td>
                <td className="mono" style={{ borderRight:"1px solid var(--hair)" }}>{r.sickLeave}</td>
                <td className="mono" style={{ borderRight:"1px solid var(--hair)" }}>{r.annualLeave}</td>
                <td className="mono" style={{ borderRight:"1px solid var(--hair)" }}>{r.layOff}</td>
                <td className="mono" style={{ borderRight:"1px solid var(--hair)" }}>{r.halfDay}</td>
                <td className="mono">{r.absent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display:"flex", flexWrap:"wrap", gap:14, marginTop:12, fontSize:11.5, color:"var(--ink-soft)" }}>
        {[...ATTENDANCE_STATUSES, "Friday"].map(s => (
          <div key={s} style={{ display:"flex", alignItems:"center", gap:6 }}>
            <span style={{ width:14, height:14, borderRadius:4, background:ATTENDANCE_BG[s], border:"1px solid var(--hair)", display:"inline-block" }} />
            {s} ({ATTENDANCE_CODE[s]})
          </div>
        ))}
      </div>

      {cellFor && (
        <MarkAttendanceModal employees={liveEmployees} initialEmployeeId={cellFor.employeeId} lockEmployee date={cellFor.date} dispatch={dispatch} onClose={()=>setCellFor(null)} />
      )}
    </div>
  );
}

// Admin-only (see isAdminLikeRole in HrPage) — salary structure + the computed monthly payroll
// report, with an Excel export matching the company's existing payroll template.
function PayrollPage({ state }) {
  const [month, setMonth] = useState(daysFromNow(0).slice(0,7));
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [salaryFor, setSalaryFor] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.hr.payroll(month).then(data => { if (!cancelled) setRows(Array.isArray(data) ? data : []); })
      .catch(err => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load payroll"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [month]);

  const refetch = async () => { setLoading(true); try { setRows(await api.hr.payroll(month)); } finally { setLoading(false); } };

  const downloadExcel = async () => {
    setExporting(true);
    try { downloadBlob(`Payroll-${month}.xlsx`, await api.hr.payrollExcel(month)); }
    catch (err) { alert(err instanceof ApiError ? err.message : "Couldn't generate the payroll report"); }
    finally { setExporting(false); }
  };

  const totalNet = rows.reduce((a,r)=>a+Number(r.netSalaryDue||0), 0);

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14, flexWrap:"wrap", gap:10 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <button className="btn btn-sm btn-ghost" onClick={()=>setMonth(m=>shiftMonth(m,-1))}>‹</button>
          <strong style={{ fontSize:14, minWidth:140, textAlign:"center" }}>{monthLabel(month)}</strong>
          <button className="btn btn-sm btn-ghost" onClick={()=>setMonth(m=>shiftMonth(m,1))}>›</button>
        </div>
        <button className="btn btn-sm btn-primary" disabled={exporting} onClick={downloadExcel}>
          <Download size={13}/> {exporting ? "Generating…" : "Download Excel"}
        </button>
      </div>

      <ReportKpis items={[
        { label:"Employees on payroll", value: rows.length },
        { label:"Total net salary due", value: money(totalNet) },
      ]} />

      {error && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{error}</div>}

      <div className="agw-card" style={{ padding:0, overflowX:"auto" }}>
        {loading ? <Empty icon={RefreshCw} text="Loading payroll…" /> : rows.length === 0 ? <Empty icon={Users} text="No active employees found." /> : (
        <table className="agw-table" style={{ minWidth: 980 }}>
          <thead><tr><th>#</th><th>Employee</th><th>Basic</th><th>HRA</th><th>Transport</th><th>Food</th><th>Other</th><th>Gross full pay</th><th>Worked days</th><th>Half day ded.</th><th>Net salary due</th><th></th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.userId}>
                <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{i + 1}</td>
                <td style={{whiteSpace:"nowrap"}}>{r.name}</td>
                <td className="mono">{money(r.basicSalary)}</td>
                <td className="mono">{money(r.hra)}</td>
                <td className="mono">{money(r.transport)}</td>
                <td className="mono">{money(r.foodAllowance)}</td>
                <td className="mono">{money(r.otherAllowance)}</td>
                <td className="mono">{money(r.grossFullPay)}</td>
                <td className="mono">{r.workedDays} / {r.workingDays}</td>
                <td className="mono">{money(r.halfDayDeduction)}</td>
                <td className="mono" style={{fontWeight:600}}>{money(r.netSalaryDue)}</td>
                <td><button className="btn btn-sm btn-ghost" onClick={()=>setSalaryFor(r)}>Edit salary</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        )}
      </div>

      {salaryFor && <SalaryModal row={salaryFor} onClose={()=>setSalaryFor(null)} onSaved={async ()=>{ setSalaryFor(null); await refetch(); }} />}
    </div>
  );
}

function SalaryModal({ row, onClose, onSaved }) {
  const [form, setForm] = useState({ basicSalary: row.basicSalary||0, hra: row.hra||0, transport: row.transport||0, foodAllowance: row.foodAllowance||0, otherAllowance: row.otherAllowance||0 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const num = (v) => Number(v) || 0;
  const gross = num(form.basicSalary) + num(form.hra) + num(form.transport) + num(form.foodAllowance) + num(form.otherAllowance);

  const save = async () => {
    setSaving(true); setError("");
    try {
      await api.hr.updateSalary(row.userId, form);
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
      setSaving(false);
    }
  };

  return (
    <Modal title={`Salary structure — ${row.name}`} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Basic salary</label><input type="number" value={form.basicSalary} onChange={ev=>setForm({...form,basicSalary:ev.target.value})} /></div>
        <div className="field"><label>HRA</label><input type="number" value={form.hra} onChange={ev=>setForm({...form,hra:ev.target.value})} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Transport</label><input type="number" value={form.transport} onChange={ev=>setForm({...form,transport:ev.target.value})} /></div>
        <div className="field"><label>Food allowance</label><input type="number" value={form.foodAllowance} onChange={ev=>setForm({...form,foodAllowance:ev.target.value})} /></div>
      </div>
      <div className="field"><label>Other allowance</label><input type="number" value={form.otherAllowance} onChange={ev=>setForm({...form,otherAllowance:ev.target.value})} /></div>
      <div className="side-note">Gross full pay (a fully-paid month): <strong>{money(gross)}</strong></div>
      {error && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{error}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
      </div>
    </Modal>
  );
}

// Admin-only, read-only — deactivated employees' last-known salary structure, kept separate from
// the live Payroll tab since they're no longer accruing attendance and have no current month to
// calculate. Reference/audit only: no editing, no payroll calc, no Excel export here.
function ResignedEmployeesPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.hr.salaries("resigned").then(data => { if (!cancelled) setRows(Array.isArray(data) ? data : []); })
      .catch(err => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load resigned employees"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <div>
      <div className="side-note" style={{ marginBottom: 14 }}>
        Deactivated employees' last-known salary structure — read-only, for reference. They don't appear in the monthly Payroll report.
      </div>
      {error && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{error}</div>}
      <div className="agw-card" style={{ padding:0, overflowX:"auto" }}>
        {loading ? <Empty icon={RefreshCw} text="Loading…" /> : rows.length === 0 ? <Empty icon={Users} text="No resigned employees found." /> : (
        <table className="agw-table" style={{ minWidth: 860 }}>
          <thead><tr><th>#</th><th>Employee</th><th>Staff File #</th><th>Job title</th><th>Basic</th><th>HRA</th><th>Transport</th><th>Food</th><th>Other</th><th>Gross full pay</th><th>Last updated</th></tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const gross = Number(r.basic_salary||0) + Number(r.hra||0) + Number(r.transport||0) + Number(r.food_allowance||0) + Number(r.other_allowance||0);
              return (
                <tr key={r.user_id}>
                  <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{i + 1}</td>
                  <td>{r.name}</td>
                  <td className="mono" style={{fontSize:12}}>{r.emp_code || "—"}</td>
                  <td style={{fontSize:12.5}}>{r.designation || "—"}</td>
                  <td className="mono">{money(r.basic_salary)}</td>
                  <td className="mono">{money(r.hra)}</td>
                  <td className="mono">{money(r.transport)}</td>
                  <td className="mono">{money(r.food_allowance)}</td>
                  <td className="mono">{money(r.other_allowance)}</td>
                  <td className="mono" style={{fontWeight:600}}>{money(gross)}</td>
                  <td className="mono" style={{fontSize:12}}>{r.updated_at ? fmtDate(r.updated_at) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        )}
      </div>
    </div>
  );
}

// Thin wrapper for the top-level "Employee Onboarding" nav item — an admin/HR user sees the
// aggregate list and can open any employee's form; everyone else is routed straight into their
// own Onboarding tab (same role-based content-flip HrPage already uses for "Leave requests" vs
// "My leave requests").
function EmployeeOnboardingNavPage({ state, dispatch, role, userId }) {
  const isAdmin = ADMIN_LIKE.includes(role) || role === "hr";
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(isAdmin);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    api.hr.onboardingList().then(setRows).finally(() => setLoading(false));
  }, [isAdmin]);

  if (!isAdmin) {
    const me = state.employees.find(e => e.id === userId);
    return me ? <EmployeeOnboardingTab dispatch={dispatch} employee={me} isAdmin={false} userId={userId} /> : null;
  }

  if (openId) {
    const emp = state.employees.find(e => e.id === openId);
    if (!emp) return null;
    return (
      <div>
        <button className="btn btn-sm btn-ghost" onClick={()=>setOpenId(null)} style={{ paddingLeft:4, marginBottom:12 }}><ChevronLeft size={14}/> Back to list</button>
        <EmployeeOnboardingTab dispatch={dispatch} employee={emp} isAdmin userId={userId} />
      </div>
    );
  }

  return <EmployeeOnboardingListPage rows={rows} loading={loading} onOpen={setOpenId} />;
}

// Full employee profile page — same page-swap pattern as CustomerDetailModal (tabbed, full-width,
// own "Back" button), consolidating what used to be scattered across the small EmployeeHrCard
// card, EditHrDetailsModal, StaffDocsModal and the Leave/Punch tabs into one place for one person.
// onBack omitted (e.g. from the "me" tab) means this is a self-view, not opened from a list.
function EmployeeDetailPage({ e, state, dispatch, isAdmin, isAdminLikeRole, userId, onBack, onRemoved }) {
  const [profileTab, setProfileTab] = useState("overview");
  const [docsFor, setDocsFor] = useState(false);
  const [leaveFor, setLeaveFor] = useState(false);
  const [punchFor, setPunchFor] = useState(false);
  const [editHrFor, setEditHrFor] = useState(false);
  const [markAttFor, setMarkAttFor] = useState(null); // date string, or null
  const [salaryModalFor, setSalaryModalFor] = useState(null);
  const [removing, setRemoving] = useState(false);
  const confirm = useConfirm();

  const [salary, setSalary] = useState(null);
  const [salaryLoading, setSalaryLoading] = useState(false);
  useEffect(() => {
    if (profileTab !== "salary" || !isAdminLikeRole) return;
    let cancelled = false;
    setSalaryLoading(true);
    api.hr.salaries(e.active === false ? "resigned" : undefined).then(rows => {
      if (cancelled) return;
      const row = (rows || []).find(r => r.user_id === e.id);
      setSalary(row ? { userId: e.id, name: e.name, basicSalary: Number(row.basic_salary||0), hra: Number(row.hra||0),
        transport: Number(row.transport||0), foodAllowance: Number(row.food_allowance||0), otherAllowance: Number(row.other_allowance||0) }
        : { userId: e.id, name: e.name, basicSalary: 0, hra: 0, transport: 0, foodAllowance: 0, otherAllowance: 0 });
    }).finally(() => { if (!cancelled) setSalaryLoading(false); });
    return () => { cancelled = true; };
  }, [profileTab, isAdminLikeRole, e.id]);

  const today = daysFromNow(0);
  const onLeaveNow = state.leaveRequests.some(r => r.employeeId === e.id && r.status === "Approved" && r.startDate <= today && r.endDate >= today);
  const todayStatus = onLeaveNow ? "Leave" : (e.attendance.find(a => a.date === today)?.status || "Present");
  const flagged = e.docs.filter(d => docState(d.expiry).label !== "Valid");
  const incentive = (state.incentiveLines || []).filter(l => l.salesperson_id === e.id && l.status === "paid").reduce((a, l) => a + Number(l.final_amount), 0);
  const canRemove = isAdmin && e.id !== userId;

  const { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range } = usePeriod("month");
  const attInPeriod = (e.attendance||[]).filter(a => inRange(a.date, range)).sort((a,b) => b.date.localeCompare(a.date));
  const attCount = (s) => attInPeriod.filter(a=>a.status===s).length;

  const myLeave = state.leaveRequests.filter(r => r.employeeId === e.id).sort((a,b) => (b.requestedAt||"").localeCompare(a.requestedAt||""));
  const myPunch = state.punchRequests.filter(r => r.employeeId === e.id).sort((a,b) => (b.requestedAt||"").localeCompare(a.requestedAt||""));

  const removeEmployee = async () => {
    if (!await confirm({ title:`Remove ${e.name}?`, body:"This permanently deletes the user account. Consider Deactivate (in Users & Roles) instead if you might need this account again.", confirmLabel:"Remove" })) return;
    setRemoving(true);
    try { await dispatch({ type:"DELETE_USER", id:e.id }); onRemoved?.(); }
    finally { setRemoving(false); }
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        {onBack && <button type="button" className="btn btn-sm btn-ghost" onClick={onBack} style={{ paddingLeft:4, marginBottom:8 }}><ChevronLeft size={14}/> Back to team</button>}
        <div style={{ display:"flex", alignItems:"center", gap:14 }}>
          {e.photoUrl ? <img src={e.photoUrl} alt={e.name} style={{ width:52, height:52, borderRadius:"50%", objectFit:"cover" }} /> : <div className="avatar" style={{ width:52, height:52, fontSize:18 }}>{e.initials}</div>}
          <div>
            <h2 style={{ margin:0, fontSize:19 }}>{e.name}{e.empCode && <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", marginLeft:8 }}>{e.empCode}</span>}</h2>
            <p className="modal-sub" style={{ marginTop:4, marginBottom:0 }}>{e.designation || "—"} · {e.dept}</p>
          </div>
          <div style={{ marginLeft:"auto", display:"flex", flexDirection:"column", alignItems:"flex-end", gap:6 }}>
            <div style={{ display:"flex", gap:6 }}>
              {e.active===false ? <Stamp tone="neutral">Deactivated</Stamp> : <Stamp tone="success">Active</Stamp>}
              <Stamp tone={attendanceTone(todayStatus)}>{todayStatus}</Stamp>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
          <button className={`tab ${profileTab==="overview"?"active":""}`} onClick={()=>setProfileTab("overview")}>Overview</button>
          <button className={`tab ${profileTab==="attendance"?"active":""}`} onClick={()=>setProfileTab("attendance")}>Attendance</button>
          <button className={`tab ${profileTab==="leave"?"active":""}`} onClick={()=>setProfileTab("leave")}>Leave requests</button>
          <button className={`tab ${profileTab==="punch"?"active":""}`} onClick={()=>setProfileTab("punch")}>Punch requests</button>
          <button className={`tab ${profileTab==="onboarding"?"active":""}`} onClick={()=>setProfileTab("onboarding")}>Onboarding</button>
          {isAdminLikeRole && <button className={`tab ${profileTab==="salary"?"active":""}`} onClick={()=>setProfileTab("salary")}>Salary</button>}
        </div>
        <div style={{ display:"flex", gap:8 }}>
          <button className="btn btn-sm" onClick={()=>setDocsFor(true)}>
            Documents ({e.docs.length}{flagged.length>0 && <span style={{color:"var(--warning)"}}> · {flagged.length} flagged</span>})
          </button>
          <button className="btn btn-sm" onClick={()=>setLeaveFor(true)}>Request leave</button>
          <button className="btn btn-sm" onClick={()=>setPunchFor(true)}>Missing punch?</button>
          {isAdmin && <button className="btn btn-sm" onClick={()=>setEditHrFor(true)}><Pencil size={13}/> Edit HR details</button>}
          {canRemove && <button className="btn btn-sm" style={{ color:"var(--danger)" }} disabled={removing} onClick={removeEmployee}><Trash2 size={13}/> Remove</button>}
        </div>
      </div>
      <div style={{ borderBottom:"1px solid var(--hair)", marginBottom:18 }} />

      {docsFor && <StaffDocsModal employee={e} dispatch={dispatch} onClose={()=>setDocsFor(false)} />}
      {leaveFor && <LeaveRequestModal employee={e} dispatch={dispatch} onClose={()=>setLeaveFor(false)} />}
      {punchFor && <PunchRequestModal employee={e} state={state} dispatch={dispatch} onClose={()=>setPunchFor(false)} />}
      {editHrFor && <EditHrDetailsModal employee={e} dispatch={dispatch} onClose={()=>setEditHrFor(false)} />}
      {markAttFor && <MarkAttendanceModal employees={[e]} initialEmployeeId={e.id} lockEmployee date={markAttFor} dispatch={dispatch} onClose={()=>setMarkAttFor(null)} />}
      {salaryModalFor && <SalaryModal row={salaryModalFor} onClose={()=>setSalaryModalFor(null)} onSaved={async ()=>{ setSalaryModalFor(null); setSalary(s=>({...s, ...salaryModalFor})); }} />}

      {profileTab === "overview" && (
        <div>
        <div style={{ maxWidth: 640 }}>
          <div className="row2">
            {e.roles.some(isSalesRole) && (
              <div className="agw-card">
                <div className="kpi-label">Incentive paid out</div>
                <div className="disp" style={{ fontSize:17, color:"var(--gold)" }}>{money(incentive)}</div>
              </div>
            )}
            <div className="agw-card">
              <div className="kpi-label">Leave balance</div>
              <div className="disp" style={{ fontSize:17 }}>{e.leaveBalance ?? 21} days</div>
            </div>
          </div>
          <div className="row2" style={{ marginTop:8 }}>
            <div className="agw-card"><div className="kpi-label">Join date</div><div style={{ fontSize:13.5, fontWeight:500, marginTop:2 }}>{e.joined ? fmtDate(e.joined) : "—"}</div></div>
            <div className="agw-card"><div className="kpi-label">Date of birth</div><div style={{ fontSize:13.5, fontWeight:500, marginTop:2 }}>{e.dateOfBirth ? fmtDate(e.dateOfBirth) : "—"}</div></div>
          </div>
          <div className="row2" style={{ marginTop:8 }}>
            <div className="agw-card"><div className="kpi-label">Nationality</div><div style={{ fontSize:13.5, fontWeight:500, marginTop:2 }}>{e.nationality || "—"}</div></div>
            <div className="agw-card"><div className="kpi-label">QID type / sponsor</div><div style={{ fontSize:13.5, fontWeight:500, marginTop:2 }}>{e.qidType || "—"}</div></div>
          </div>
          {(e.mobileN || e.mobileP || e.mobileC) && (
            <div className="agw-card" style={{ marginTop:8 }}>
              <div className="kpi-label">Mobile numbers</div>
              <div style={{ fontSize:12.5, marginTop:4, display:"flex", gap:14, flexWrap:"wrap" }}>
                {e.mobileN && <span>N: <span className="mono">{e.mobileN}</span></span>}
                {e.mobileP && <span>P: <span className="mono">{e.mobileP}</span></span>}
                {e.mobileC && <span>C: <span className="mono">{e.mobileC}</span></span>}
              </div>
            </div>
          )}
          {(() => {
            const passportDoc = e.docs.find(d => d.type === "Passport");
            const qidDoc = e.docs.find(d => d.type === "QID");
            const visaDoc = e.docs.find(d => d.type === "Visa");
            if (!passportDoc && !qidDoc && !visaDoc) return null;
            const row = (label, doc) => doc && (
              <div className="agw-card">
                <div className="kpi-label">{label}</div>
                <div style={{ fontSize:13.5, fontWeight:500, marginTop:2 }}>{doc.number || "—"}</div>
                {doc.expiry && (
                  <div style={{ fontSize:11, marginTop:2, display:"flex", alignItems:"center", gap:5 }}>
                    <span style={{ color:"var(--ink-soft)" }}>Exp {fmtDate(doc.expiry)}</span>
                    <Stamp tone={docState(doc.expiry).cls.replace("stamp-","")}>{docState(doc.expiry).label}</Stamp>
                  </div>
                )}
              </div>
            );
            return (
              <div style={{ marginTop:8, display:"flex", flexDirection:"column", gap:8 }}>
                {(passportDoc || qidDoc) && <div className="row2">{row("Passport", passportDoc)}{row("QID", qidDoc)}</div>}
                {visaDoc && row("Visa", visaDoc)}
              </div>
            );
          })()}
          <div className="agw-card" style={{ marginTop:8, display:"flex", alignItems:"center", gap:8 }}>
            <div className="kpi-label" style={{ flexShrink:0 }}>Google Cloud</div>
            {isAdmin ? (
              <CloudLinkButton url={e.cloudLink} onSave={(url)=>dispatch({type:"SET_USER_CLOUD_LINK", employeeId:e.id, url})} />
            ) : e.cloudLink ? (
              <a href={e.cloudLink} target="_blank" rel="noreferrer" className="pill" style={{ display:"inline-flex", alignItems:"center", gap:4, color:"var(--info)", textDecoration:"none" }}><Link2 size={11}/> Cloud file</a>
            ) : <span style={{ fontSize:12, color:"var(--ink-soft)" }}>—</span>}
          </div>
        </div>
        <div style={{ maxWidth: 900 }}>
          <EmployeeOnboardingSummary employee={e} isOwner={e.id === userId} isAdmin={isAdmin} />
        </div>
        </div>
      )}

      {profileTab === "attendance" && (
        <div>
          <div style={{ marginBottom:16 }}><PeriodFilter period={period} setPeriod={setPeriod} customFrom={customFrom} setCustomFrom={setCustomFrom} customTo={customTo} setCustomTo={setCustomTo} /></div>
          <ReportKpis items={[
            { label:"Present", value: attCount("Present") },
            { label:"Sick leave", value: attCount("Sick Leave") },
            { label:"Annual leave", value: attCount("Annual Leave") },
            { label:"Lay off", value: attCount("Lay Off") },
            { label:"Half day", value: attCount("Half Day") },
            { label:"Absent", value: attCount("Absent") },
          ]} />
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {attInPeriod.map(a => (
              <div key={a.date} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
                <span className="mono" style={{fontSize:12, flex:"1 1 100px"}}>{fmtDate(a.date)}</span>
                <Stamp tone={attendanceTone(a.status)}>{a.status}</Stamp>
                <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>In {a.inTime || "—"}</span>
                <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>Out {a.outTime || "—"}</span>
                {isAdmin && <span style={{ marginLeft:"auto" }}><button className="btn btn-sm btn-ghost" onClick={()=>setMarkAttFor(a.date)}>Edit</button></span>}
              </div>
            ))}
            {attInPeriod.length === 0 && <div className="agw-card" style={{color:"var(--ink-soft)"}}>No attendance marked in this period.</div>}
          </div>
        </div>
      )}

      {profileTab === "leave" && (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {myLeave.map(r => (
            <div key={r.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
              <span className="pill">{r.type}</span>
              <span className="mono" style={{fontSize:12, flex:"1 1 160px"}}>{fmtDate(r.startDate)} – {fmtDate(r.endDate)}</span>
              <span style={{ flex:"2 1 200px", minWidth:0, fontSize:12.5, color:"var(--ink-soft)" }}>{r.reason || "—"}</span>
              <Stamp tone={r.status==="Approved"?"success":r.status==="Rejected"?"danger":"warning"}>{r.status}</Stamp>
              {isAdmin && r.status === "Pending" && <span style={{ display:"flex", gap:6, marginLeft:"auto" }}>
                <button className="btn btn-sm" onClick={()=>dispatch({type:"UPDATE_LEAVE_STATUS", id:r.id, status:"Approved", decidedBy:"HR"})}>Approve</button>
                <button className="btn btn-sm" style={{color:"var(--danger)"}} onClick={()=>dispatch({type:"UPDATE_LEAVE_STATUS", id:r.id, status:"Rejected", decidedBy:"HR"})}>Reject</button>
              </span>}
            </div>
          ))}
          {myLeave.length === 0 && <div className="agw-card" style={{color:"var(--ink-soft)"}}>No leave requests yet.</div>}
        </div>
      )}

      {profileTab === "punch" && (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {myPunch.map(r => (
            <div key={r.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
              <span className="mono" style={{fontSize:12, flex:"1 1 100px"}}>{fmtDate(r.date)}</span>
              <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>In {r.inTime || "—"}</span>
              <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>Out {r.outTime || "—"}</span>
              <span style={{ flex:"2 1 200px", minWidth:0, fontSize:12.5, color:"var(--ink-soft)" }}>{r.reason || "—"}</span>
              <Stamp tone={r.status==="Approved"?"success":r.status==="Rejected"?"danger":"warning"}>{r.status}</Stamp>
              {isAdmin && r.status === "Pending" && <span style={{ display:"flex", gap:6, marginLeft:"auto" }}>
                <button className="btn btn-sm" onClick={()=>dispatch({type:"UPDATE_PUNCH_REQUEST_STATUS", id:r.id, status:"Approved"})}>Approve</button>
                <button className="btn btn-sm" style={{color:"var(--danger)"}} onClick={()=>dispatch({type:"UPDATE_PUNCH_REQUEST_STATUS", id:r.id, status:"Rejected"})}>Reject</button>
              </span>}
            </div>
          ))}
          {myPunch.length === 0 && <div className="agw-card" style={{color:"var(--ink-soft)"}}>No punch requests yet.</div>}
        </div>
      )}

      {profileTab === "onboarding" && (
        <EmployeeOnboardingTab dispatch={dispatch} employee={e} isAdmin={isAdmin} userId={userId} />
      )}

      {profileTab === "salary" && isAdminLikeRole && (
        <div style={{ maxWidth: 480 }}>
          {salaryLoading || !salary ? <Empty icon={RefreshCw} text="Loading salary…" /> : (
            <div className="agw-card">
              <div className="row2">
                <div><div className="kpi-label">Basic salary</div><div style={{ fontSize:14, fontWeight:500 }}>{money(salary.basicSalary)}</div></div>
                <div><div className="kpi-label">HRA</div><div style={{ fontSize:14, fontWeight:500 }}>{money(salary.hra)}</div></div>
              </div>
              <div className="row2" style={{ marginTop:8 }}>
                <div><div className="kpi-label">Transport</div><div style={{ fontSize:14, fontWeight:500 }}>{money(salary.transport)}</div></div>
                <div><div className="kpi-label">Food allowance</div><div style={{ fontSize:14, fontWeight:500 }}>{money(salary.foodAllowance)}</div></div>
              </div>
              <div style={{ marginTop:8 }}><div className="kpi-label">Other allowance</div><div style={{ fontSize:14, fontWeight:500 }}>{money(salary.otherAllowance)}</div></div>
              <div className="side-note" style={{ marginTop:10 }}>Gross full pay: <strong>{money(salary.basicSalary+salary.hra+salary.transport+salary.foodAllowance+salary.otherAllowance)}</strong></div>
              {e.active === false ? (
                <div className="side-note" style={{ marginTop:12 }}>Deactivated — read-only. See the Resigned tab in HR.</div>
              ) : (
                <button className="btn btn-sm btn-primary" style={{ marginTop:12 }} onClick={()=>setSalaryModalFor(salary)}>Edit salary</button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EmployeeHrCard({ e, state, dispatch, isAdmin, userId, onOpenDocs, onOpenLeave, onMarkAttendance, onRequestPunch, onEditHr, onRemoveUser, onViewProfile }) {
  const today = daysFromNow(0);
  const todayEntry = e.attendance.find(a => a.date === today);
  const todayStatus = todayEntry?.status || "Present";
  const onLeaveToday = state.leaveRequests.some(r => r.employeeId === e.id && r.status === "Approved" && r.startDate <= today && r.endDate >= today);
  const status = onLeaveToday ? "Leave" : todayStatus;
  const flagged = e.docs.filter(d => docState(d.expiry).label !== "Valid");
  // Paid-out total only — state.incentiveLines is the admin-wide list (empty for a non-admin
  // viewer, who simply won't see this tile at all; see isSalesRole guard below).
  const incentive = (state.incentiveLines || []).filter(l => l.salesperson_id === e.id && l.status === "paid").reduce((a, l) => a + Number(l.final_amount), 0);
  const isSelf = e.id === userId;
  const canEditPhoto = isAdmin || isSelf;

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const handlePhotoChange = async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    setUploadingPhoto(true);
    try {
      await dispatch({ type:"SET_EMPLOYEE_PHOTO", employeeId: e.id, file });
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Couldn't upload photo — please try again.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="agw-card">
      {(onEditHr || onRemoveUser) && (
        <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:4 }}>
          <RowActions onEdit={onEditHr} onRemove={onRemoveUser} />
        </div>
      )}
      <div style={{ display:"flex", gap:12, alignItems:"flex-start" }}>
        <div style={{ position:"relative", width:48, height:48, flexShrink:0 }}>
          {e.photoUrl ? (
            <img src={e.photoUrl} alt={e.name} style={{ width:48, height:48, borderRadius:"50%", objectFit:"cover", display:"block" }} />
          ) : (
            <div className="avatar" style={{ width:48, height:48, fontSize:16 }}>{e.initials}</div>
          )}
          {canEditPhoto && (
            <label style={{ position:"absolute", bottom:-2, right:-2, width:18, height:18, borderRadius:"50%", background:"var(--brand)",
              display:"flex", alignItems:"center", justifyContent:"center", cursor: uploadingPhoto ? "wait" : "pointer", border:"1.5px solid #fff", opacity: uploadingPhoto ? 0.6 : 1 }} title="Update profile photo">
              <Camera size={10} color="#fff" />
              <input type="file" accept="image/*" style={{ display:"none" }} onChange={handlePhotoChange} disabled={uploadingPhoto} />
            </label>
          )}
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <strong style={{ fontSize:14.5 }}>{e.name}</strong>{e.empCode && <span className="mono" style={{ fontSize:11, color:"var(--ink-soft)", marginLeft:6 }}>{e.empCode}</span>}
          <div style={{ fontSize:12, color:"var(--ink-soft)" }}>{e.designation}</div>
        </div>
        <div style={{ textAlign:"right" }}>
          <Stamp tone={attendanceTone(status)}>{status}</Stamp>
          {isAdmin && <div><button className="btn btn-sm btn-ghost" style={{ fontSize:11, padding:"2px 6px", marginTop:4 }} onClick={()=>onMarkAttendance(e)}>Change</button></div>}
        </div>
      </div>

      {todayEntry?.inTime && (
        <div style={{ fontSize:11, color:"var(--ink-soft)", marginTop:8 }}>
          Punched in {todayEntry.inTime}{todayEntry.outTime ? ` · out ${todayEntry.outTime}` : " · not punched out yet"}
        </div>
      )}

      <div className="row2" style={{ marginTop: 12 }}>
        {e.roles.some(isSalesRole) && (
          <div style={{ background:"var(--page)", borderRadius:10, padding:"8px 10px" }}>
            <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Incentive paid out</div>
            <div className="disp" style={{ fontSize:15, color:"var(--gold)" }}>{money(incentive)}</div>
          </div>
        )}
        <div style={{ background:"var(--page)", borderRadius:10, padding:"8px 10px" }}>
          <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Leave balance</div>
          <div className="disp" style={{ fontSize:15 }}>{e.leaveBalance ?? 21} days</div>
        </div>
      </div>

      <div className="row2" style={{ marginTop: 8 }}>
        <div style={{ background:"var(--page)", borderRadius:10, padding:"8px 10px" }}>
          <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Join date</div>
          <div style={{ fontSize:13, fontWeight:500, marginTop:2 }}>{e.joined ? fmtDate(e.joined) : "—"}</div>
        </div>
        <div style={{ background:"var(--page)", borderRadius:10, padding:"8px 10px" }}>
          <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Date of birth</div>
          <div style={{ fontSize:13, fontWeight:500, marginTop:2 }}>{e.dateOfBirth ? fmtDate(e.dateOfBirth) : "—"}</div>
        </div>
      </div>

      <div className="row2" style={{ marginTop: 8 }}>
        <div style={{ background:"var(--page)", borderRadius:10, padding:"8px 10px" }}>
          <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Nationality</div>
          <div style={{ fontSize:13, fontWeight:500, marginTop:2 }}>{e.nationality || "—"}</div>
        </div>
        <div style={{ background:"var(--page)", borderRadius:10, padding:"8px 10px" }}>
          <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>QID type</div>
          <div style={{ fontSize:13, fontWeight:500, marginTop:2 }}>{e.qidType || "—"}</div>
        </div>
      </div>
      {(e.mobileN || e.mobileP || e.mobileC) && (
        <div style={{ marginTop: 8 }}>
          <div style={{ background:"var(--page)", borderRadius:10, padding:"8px 10px" }}>
            <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>Mobile numbers</div>
            <div style={{ fontSize:12.5, marginTop:2, display:"flex", gap:14, flexWrap:"wrap" }}>
              {e.mobileN && <span>N: <span className="mono">{e.mobileN}</span></span>}
              {e.mobileP && <span>P: <span className="mono">{e.mobileP}</span></span>}
              {e.mobileC && <span>C: <span className="mono">{e.mobileC}</span></span>}
            </div>
          </div>
        </div>
      )}

      {(() => {
        const passportDoc = e.docs.find(d => d.type === "Passport");
        const qidDoc = e.docs.find(d => d.type === "QID");
        const visaDoc = e.docs.find(d => d.type === "Visa");
        if (!passportDoc && !qidDoc && !visaDoc) return null;
        const row = (label, doc) => doc && (
          <div style={{ background:"var(--page)", borderRadius:10, padding:"8px 10px" }}>
            <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em" }}>{label}</div>
            <div style={{ fontSize:13, fontWeight:500, marginTop:2 }}>{doc.number || "—"}</div>
            {doc.expiry && (
              <div style={{ fontSize:11, marginTop:2, display:"flex", alignItems:"center", gap:5 }}>
                <span style={{ color:"var(--ink-soft)" }}>Exp {fmtDate(doc.expiry)}</span>
                <Stamp tone={docState(doc.expiry).cls.replace("stamp-","")}>{docState(doc.expiry).label}</Stamp>
              </div>
            )}
          </div>
        );
        return (
          <div style={{ marginTop: 8, display:"flex", flexDirection:"column", gap:8 }}>
            {(passportDoc || qidDoc) && (
              <div className="row2">
                {row("Passport", passportDoc)}
                {row("QID", qidDoc)}
              </div>
            )}
            {visaDoc && row("Visa", visaDoc)}
          </div>
        );
      })()}

      <div style={{ marginTop:8, display:"flex", alignItems:"center", gap:8, background:"var(--page)", borderRadius:10, padding:"8px 10px" }}>
        <div style={{ fontSize:10.5, color:"var(--ink-soft)", textTransform:"uppercase", letterSpacing:".03em", flexShrink:0 }}>Google Cloud</div>
        {isAdmin ? (
          <CloudLinkButton url={e.cloudLink} onSave={(url)=>dispatch({type:"SET_USER_CLOUD_LINK", employeeId:e.id, url})} />
        ) : e.cloudLink ? (
          <a href={e.cloudLink} target="_blank" rel="noreferrer" className="pill" style={{ display:"inline-flex", alignItems:"center", gap:4, color:"var(--info)", textDecoration:"none" }}>
            <Link2 size={11}/> Cloud file
          </a>
        ) : <span style={{ fontSize:12, color:"var(--ink-soft)" }}>—</span>}
      </div>

      <div style={{ display:"flex", gap:8, marginTop:12, flexWrap:"wrap" }}>
        <button className="btn btn-sm" style={{ flex:1 }} onClick={onOpenDocs}>
          Documents ({e.docs.length}{flagged.length>0 && <span style={{color:"var(--warning)"}}> · {flagged.length} flagged</span>})
        </button>
        <button className="btn btn-sm" style={{ flex:1 }} onClick={onOpenLeave}>Request leave</button>
        <button className="btn btn-sm" style={{ flex:1 }} onClick={onRequestPunch}>Missing punch?</button>
      </div>
      {onViewProfile && <button className="btn btn-sm btn-primary" style={{ width:"100%", marginTop:8 }} onClick={onViewProfile}>View full profile</button>}
    </div>
  );
}

function LeaveRequestsTable({ state, dispatch, isAdmin, userId }) {
  const [removeReq, setRemoveReq] = useState(null);
  const confirm = useConfirm();
  const nameFor = (id) => state.employees.find(e=>e.id===id)?.name || id;
  const rows = isAdmin ? state.leaveRequests : state.leaveRequests.filter(r => r.employeeId === userId);

  return (
    <div>
      {rows.length === 0 ? <div className="agw-card"><Empty icon={CalendarClock} text={isAdmin ? "No leave requests yet." : "You haven't requested any leave yet."} /></div> : (
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {rows.map(r => (
          <div key={r.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
            {isAdmin && <span style={{ flex:"1 1 140px", minWidth:0, fontSize:13.5, fontWeight:500 }}>{nameFor(r.employeeId)}</span>}
            <span className="pill">{r.type}</span>
            <span className="mono" style={{fontSize:12}}>{fmtDate(r.startDate)} – {fmtDate(r.endDate)}</span>
            <span style={{ flex:"1 1 160px", minWidth:0, fontSize:12.5, color:"var(--ink-soft)" }}>{r.reason || "—"}</span>
            <Stamp tone={r.status==="Approved"?"success":r.status==="Rejected"?"danger":"warning"}>{r.status}</Stamp>
            <span style={{ display:"flex", gap:6, marginLeft:"auto" }}>
              {isAdmin && r.status === "Pending" && <>
                <button className="btn btn-sm" onClick={()=>dispatch({type:"UPDATE_LEAVE_STATUS", id:r.id, status:"Approved", decidedBy:"HR"})}>Approve</button>
                <button className="btn btn-sm" style={{color:"var(--danger)"}} onClick={async ()=>{
                  if (await confirm({ title:"Reject this leave request?", body:`${nameFor(r.employeeId)} — ${r.type}, ${fmtDate(r.startDate)} to ${fmtDate(r.endDate)}.`, confirmLabel:"Reject" }))
                    dispatch({type:"UPDATE_LEAVE_STATUS", id:r.id, status:"Rejected", decidedBy:"HR"});
                }}>Reject</button>
              </>}
              {(isAdmin || r.status === "Pending") && <RowActions onRemove={()=>setRemoveReq(r)} />}
            </span>
          </div>
        ))}
      </div>)}
      {removeReq && <ConfirmModal title="Remove this leave request?" body={`${nameFor(removeReq.employeeId)} — ${removeReq.type}, ${fmtDate(removeReq.startDate)} to ${fmtDate(removeReq.endDate)}.`}
        onConfirm={()=>dispatch({type:"DELETE_LEAVE_REQUEST", id:removeReq.id})} onClose={()=>setRemoveReq(null)} />}
    </div>
  );
}

function MarkAttendanceModal({ employees, initialEmployeeId, lockEmployee, date, dispatch, onClose }) {
  const [employeeId, setEmployeeId] = useState(initialEmployeeId || employees[0]?.id || "");
  const [saving, setSaving] = useState(false);
  const theDate = date || daysFromNow(0);
  const isToday = theDate === daysFromNow(0);
  const isFriday = new Date(theDate + "T00:00:00").getDay() === 5;
  const emp = employees.find(x => x.id === employeeId);
  const currentStatus = emp?.attendance.find(a => a.date === theDate)?.status || "Present";

  const mark = async (status) => {
    setSaving(true);
    try {
      await dispatch({ type:"MARK_ATTENDANCE", employeeId: emp.id, date: theDate, status, by:"HR" });
      onClose();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
      setSaving(false);
    }
  };

  return (
    <Modal title="Mark attendance" sub={`${isToday ? "Today — " : ""}${fmtDate(theDate)}. Defaults to Present unless changed.`} onClose={onClose}>
      <div className="field"><label>Team member</label>
        <select value={employeeId} onChange={e=>setEmployeeId(e.target.value)} disabled={!!lockEmployee}>
          {employees.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      {emp && (isFriday ? (
        <div className="side-note">Friday is a fixed day off and can't be marked as anything else.</div>
      ) : (
        <>
          <div style={{ fontSize:12.5, color:"var(--ink-soft)", marginBottom:10 }}>Current status: <Stamp tone={attendanceTone(currentStatus)}>{currentStatus}</Stamp></div>
          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            {ATTENDANCE_STATUSES.map(s => (
              <button key={s} className="btn" disabled={saving} style={{
                  background: currentStatus===s ? "var(--brand)" : "var(--surface)", color: currentStatus===s ? "#fff" : "var(--ink)",
                  borderColor: currentStatus===s ? "var(--brand)" : "var(--hair)" }}
                onClick={()=>mark(s)}>{s}</button>
            ))}
          </div>
        </>
      ))}
      <div style={{ display:"flex", justifyContent:"flex-end", marginTop:18 }}>
        <button className="btn btn-primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}

function LeaveRequestModal({ employee: e, dispatch, onClose }) {
  const [form, setForm] = useState({ type:"Annual", startDate: daysFromNow(1), endDate: daysFromNow(2), reason:"" });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const submit = async () => {
    setSaving(true);
    setSaveError("");
    try {
      await dispatch({type:"ADD_LEAVE_REQUEST", payload:{...form, employeeId:e.id}});
      onClose();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't submit — please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Request leave — ${e.name}`} onClose={onClose}>
      <div className="row2">
        <div className="field"><label>Type</label>
          <select value={form.type} onChange={ev=>setForm({...form,type:ev.target.value})}>
            {["Annual","Sick","Unpaid","Emergency"].map(t=><option key={t}>{t}</option>)}
          </select>
        </div>
        <div />
      </div>
      <div className="row2">
        <div className="field"><label>Start date</label><input type="date" value={form.startDate} onChange={ev=>setForm({...form,startDate:ev.target.value})} /></div>
        <div className="field"><label>End date</label><input type="date" value={form.endDate} onChange={ev=>setForm({...form,endDate:ev.target.value})} /></div>
      </div>
      <div className="field"><label>Reason</label><textarea rows={2} value={form.reason} onChange={ev=>setForm({...form,reason:ev.target.value})} placeholder="Optional" /></div>
      {saveError && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={saving} onClick={submit}>{saving ? "Submitting…" : "Submit request"}</button>
      </div>
    </Modal>
  );
}

// A missed punch on date D can only be reported up to 11:30 AM local time on D+1.
function punchRequestDeadline(dateStr) {
  const [y,m,d] = dateStr.split("-").map(Number);
  return new Date(y, m-1, d+1, 11, 30, 0, 0);
}
const isPastPunchDeadline = (dateStr) => new Date() > punchRequestDeadline(dateStr);
const PUNCH_REQUEST_MONTHLY_LIMIT = 3;

function PunchRequestModal({ employee: e, state, dispatch, onClose }) {
  const [form, setForm] = useState({ date: daysFromNow(0), inTime:"09:00", outTime:"18:00", reason:"" });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;
  const usedThisMonth = state.punchRequests.filter(r => r.employeeId===e.id && (r.requestedAt||"").startsWith(ym)).length;
  const limitReached = usedThisMonth >= PUNCH_REQUEST_MONTHLY_LIMIT;
  const futureDate = form.date > daysFromNow(0);
  const pastDeadline = !futureDate && isPastPunchDeadline(form.date);
  const canSubmit = !limitReached && !pastDeadline && !futureDate && form.reason.trim();

  const submit = async () => {
    setSaving(true);
    setSaveError("");
    try {
      await dispatch({type:"ADD_PUNCH_REQUEST", payload:{...form, employeeId:e.id}});
      onClose();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't submit — please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Request punch correction — ${e.name}`} sub="Report a missing or incorrect punch in/out for a specific day." onClose={onClose}>
      {limitReached ? (
        <div className="side-note" style={{ marginTop:0, borderColor:"#EFC3BC", background:"var(--danger-tint)" }}>
          <AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>You've used all {PUNCH_REQUEST_MONTHLY_LIMIT} punch correction requests allowed this month ({usedThisMonth}/{PUNCH_REQUEST_MONTHLY_LIMIT}). Try again next month.
        </div>
      ) : (
        <div className="side-note" style={{ marginTop:0 }}>{usedThisMonth}/{PUNCH_REQUEST_MONTHLY_LIMIT} requests used this month. Must be submitted by 11:30 AM the day after the missed punch.</div>
      )}
      <div className="field"><label>Date</label><input type="date" max={daysFromNow(0)} value={form.date} onChange={ev=>setForm({...form,date:ev.target.value})} disabled={limitReached} /></div>
      {!limitReached && pastDeadline && (
        <div className="side-note" style={{ marginTop:0, borderColor:"#EFC3BC", background:"var(--danger-tint)" }}>
          <AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>Too late to request for this date — the window closed at 11:30 AM the next day.
        </div>
      )}
      <div className="row2">
        <div className="field"><label>Punch in</label><input type="time" value={form.inTime} onChange={ev=>setForm({...form,inTime:ev.target.value})} disabled={limitReached} /></div>
        <div className="field"><label>Punch out</label><input type="time" value={form.outTime} onChange={ev=>setForm({...form,outTime:ev.target.value})} disabled={limitReached} /></div>
      </div>
      <div className="field"><label>Reason</label><textarea rows={2} value={form.reason} onChange={ev=>setForm({...form,reason:ev.target.value})} placeholder="e.g. Forgot to mark attendance, was on-site at a client visit..." disabled={limitReached} /></div>
      {saveError && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!canSubmit || saving} onClick={submit}>{saving ? "Submitting…" : "Submit request"}</button>
      </div>
    </Modal>
  );
}

function PunchRequestsTable({ state, dispatch, isAdmin, userId }) {
  const [removeReq, setRemoveReq] = useState(null);
  const confirm = useConfirm();
  const nameFor = (id) => state.employees.find(e=>e.id===id)?.name || id;
  const rows = isAdmin ? state.punchRequests : state.punchRequests.filter(r => r.employeeId === userId);

  return (
    <div>
      {rows.length === 0 ? <div className="agw-card"><Empty icon={CalendarClock} text={isAdmin ? "No punch correction requests yet." : "You haven't requested any punch corrections yet."} /></div> : (
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {rows.map(r => (
          <div key={r.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
            {isAdmin && <span style={{ flex:"1 1 140px", minWidth:0, fontSize:13.5, fontWeight:500 }}>{nameFor(r.employeeId)}</span>}
            <span className="mono" style={{fontSize:12}}>{fmtDate(r.date)}</span>
            <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>In {r.inTime || "—"}</span>
            <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>Out {r.outTime || "—"}</span>
            <span style={{ flex:"1 1 180px", minWidth:0, fontSize:12.5, color:"var(--ink-soft)" }}>{r.reason || "—"}</span>
            <Stamp tone={r.status==="Approved"?"success":r.status==="Rejected"?"danger":"warning"}>{r.status}</Stamp>
            <span style={{ display:"flex", gap:6, marginLeft:"auto" }}>
              {isAdmin && r.status === "Pending" && <>
                <button className="btn btn-sm" onClick={()=>dispatch({type:"UPDATE_PUNCH_REQUEST_STATUS", id:r.id, status:"Approved", decidedBy:"HR"})}>Approve</button>
                <button className="btn btn-sm" style={{color:"var(--danger)"}} onClick={async ()=>{
                  if (await confirm({ title:"Reject this punch correction?", body:`${nameFor(r.employeeId)} — ${fmtDate(r.date)}.`, confirmLabel:"Reject" }))
                    dispatch({type:"UPDATE_PUNCH_REQUEST_STATUS", id:r.id, status:"Rejected", decidedBy:"HR"});
                }}>Reject</button>
              </>}
              {(isAdmin || r.status === "Pending") && <RowActions onRemove={()=>setRemoveReq(r)} />}
            </span>
          </div>
        ))}
      </div>)}
      {removeReq && <ConfirmModal title="Remove this punch request?" body={`${nameFor(removeReq.employeeId)} — ${fmtDate(removeReq.date)}.`}
        onConfirm={()=>dispatch({type:"DELETE_PUNCH_REQUEST", id:removeReq.id})} onClose={()=>setRemoveReq(null)} />}
    </div>
  );
}

function StaffDocsModal({ employee: e, dispatch, onClose }) {
  const blankDoc = { type:"Qatar ID", number:"", expiry: daysFromNow(365), cloudLink:"" };
  const [doc, setDoc] = useState(blankDoc);
  const [editingId, setEditingId] = useState(null);
  const [removeDoc, setRemoveDoc] = useState(null);

  const startEdit = (d) => { setEditingId(d.id); setDoc({ type:d.type, number:d.number, expiry:d.expiry, cloudLink:d.cloudLink||"" }); };
  const cancelEdit = () => { setEditingId(null); setDoc(blankDoc); };
  const save = () => {
    if (editingId) dispatch({type:"UPDATE_EMPLOYEE_DOC", employeeId:e.id, docId:editingId, payload:doc});
    else dispatch({type:"ADD_EMPLOYEE_DOC", employeeId:e.id, doc});
    cancelEdit();
  };

  return (
    <Modal title={`Documents — ${e.name}`} sub="Staff document vault" onClose={onClose} width={640}>
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {e.docs.map(d => {
          const st = docState(d.expiry);
          return (
            <div key={d.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
              <span style={{ flex:"1 1 120px", minWidth:0, fontSize:13.5, fontWeight:500 }}>{d.type}</span>
              <span className="mono" style={{fontSize:13}}>{d.number}</span>
              <span className="mono" style={{fontSize:12,color:"var(--ink-soft)"}}>{fmtDate(d.expiry)}</span>
              <Stamp tone={st.cls.replace("stamp-","")}>{st.label}</Stamp>
              <CloudLinkButton url={d.cloudLink} onSave={(url)=>dispatch({type:"SET_STAFF_DOC_CLOUD_LINK", employeeId:e.id, docId:d.id, url})} />
              <span style={{ marginLeft:"auto" }}><RowActions onEdit={()=>startEdit(d)} onRemove={()=>setRemoveDoc(d)} /></span>
            </div>
          );
        })}
        {e.docs.length === 0 && <div className="agw-card" style={{color:"var(--ink-soft)"}}>No documents on file yet.</div>}
      </div>

      <div className="agw-card" style={{ marginTop: 16 }}>
        <strong style={{ fontSize:13 }}>{editingId ? "Edit document" : "Add document"}</strong>
        <div className="row3" style={{ marginTop: 10 }}>
          <div className="field"><label>Type</label><input value={doc.type} onChange={ev=>setDoc({...doc,type:ev.target.value})} /></div>
          <div className="field"><label>Number</label><input value={doc.number} onChange={ev=>setDoc({...doc,number:ev.target.value})} /></div>
          <div className="field"><label>Expiry</label><input type="date" value={doc.expiry} onChange={ev=>setDoc({...doc,expiry:ev.target.value})} /></div>
        </div>
        <div className="field"><label>Cloud storage link (optional)</label><input value={doc.cloudLink} onChange={ev=>setDoc({...doc,cloudLink:ev.target.value})} placeholder="Google Drive / OneDrive / SharePoint link" /></div>
        <div style={{ display:"flex", gap:8 }}>
          <button className="btn btn-primary btn-sm" onClick={save}>{editingId ? "Save changes" : "Add document"}</button>
          {editingId && <button className="btn btn-sm" onClick={cancelEdit}>Cancel</button>}
        </div>
      </div>

      {removeDoc && <ConfirmModal title={`Remove ${removeDoc.type}?`} body="This document will be removed from the staff record." onConfirm={()=>dispatch({type:"DELETE_EMPLOYEE_DOC", employeeId:e.id, docId:removeDoc.id})} onClose={()=>setRemoveDoc(null)} />}
    </Modal>
  );
}


/* ---------------------------------------------------------------------- */
/* USERS & ROLES (ADMIN)                                                   */
/* ---------------------------------------------------------------------- */

function UsersPage({ state, dispatch, role, glassTheme }) {
  const [tab, setTab] = useState("users");
  const blank = { name:"", email:"", password:"", roles:["sales_exec"], dept:"Sales", initials:"", joinedDate: daysFromNow(0), dateOfBirth:"", designation:"", category:"Staff", listAsEmployee:true, payrollExempt:false };
  const [showAdd, setShowAdd] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [removeUser, setRemoveUser] = useState(null);
  const [form, setForm] = useState(blank);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const toggleRole = (r) => setForm(f => ({ ...f, roles: f.roles.includes(r) ? f.roles.filter(x=>x!==r) : [...f.roles, r] }));
  const [query, setQuery] = useState("");
  // Deactivated accounts are hidden from the main list by default — toggle to bring them back
  // into view instead of having them clutter every page of active users.
  const [showDeactivated, setShowDeactivated] = useState(false);
  const deactivatedCount = state.employees.filter(e => e.active === false).length;
  const visibleUsers = state.employees.filter(e =>
    (showDeactivated || e.active !== false) &&
    [e.name, e.dept, e.designation, e.email].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const pg = usePagination(visibleUsers);

  const openEdit = (e) => { setEditUser(e); setForm({ name:e.name, email:e.email||"", password:"", roles:e.roles, dept:e.dept, initials:e.initials, joinedDate: (e.joined||"").slice(0,10), dateOfBirth: (e.dateOfBirth||"").slice(0,10), designation:e.designation||"", category:e.category||"Staff", listAsEmployee: e.listAsEmployee !== false, payrollExempt: !!e.payrollExempt }); setSaveError(""); };
  const closeModal = () => { setShowAdd(false); setEditUser(null); setForm(blank); setSaveError(""); };

  // Not fire-and-forget: a rejected dispatch (e.g. "email already in use") used to be silently
  // swallowed while the modal closed anyway, making a failed save look like it had succeeded.
  const handleSave = async () => {
    setSaving(true);
    setSaveError("");
    try {
      if (editUser) {
        const payload = { name: form.name, email: form.email, roles: form.roles, dept: form.dept, initials: form.initials, joinedDate: form.joinedDate, dateOfBirth: form.dateOfBirth, designation: form.designation, category: form.category, listAsEmployee: form.listAsEmployee, payrollExempt: form.payrollExempt };
        await dispatch({type:"UPDATE_USER", id:editUser.id, payload});
        if (form.password) await dispatch({type:"RESET_USER_PASSWORD", id:editUser.id, password: form.password});
      } else {
        await dispatch({type:"ADD_USER", payload:form});
      }
      closeModal();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 14, flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
          <button className={`tab ${tab==="users"?"active":""}`} onClick={()=>setTab("users")}>Users</button>
          <button className={`tab ${tab==="access"?"active":""}`} onClick={()=>setTab("access")}>Module Access</button>
          <button className={`tab ${tab==="approval"?"active":""}`} onClick={()=>setTab("approval")}>Approval Process Workflow</button>
        </div>
        {tab === "users" && (
          <div style={{ display:"flex", gap:8, alignItems:"center" }}>
            <div style={{ position:"relative", maxWidth: 260 }}>
              <Search size={15} style={{ position:"absolute", left:12, top:9, color:"var(--ink-soft)" }} />
              <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search users"
                style={{ width:"100%", border:"1px solid var(--hair)", borderRadius:10, padding:"7px 12px 7px 34px", fontSize:13, background:"var(--surface)" }} />
            </div>
            {deactivatedCount > 0 && (
              <label style={{ display:"flex", alignItems:"center", gap:6, fontSize:12.5, color:"var(--ink-soft)", whiteSpace:"nowrap" }}>
                <input type="checkbox" checked={showDeactivated} onChange={e=>setShowDeactivated(e.target.checked)} />
                Show deactivated ({deactivatedCount})
              </label>
            )}
            <button className="btn btn-sm" onClick={()=>exportCSV("users.csv",
              ["Name","Email","Designation","Roles","Category","Department","Status"],
              visibleUsers.map(e=>[e.name, e.email||"", e.designation||"", e.roles.map(r=>ROLE_LABEL[r]).join(", "), e.category||"Staff", e.dept, e.active===false?"Deactivated":"Active"]))}>
              <Download size={13}/> Export
            </button>
            <button className="btn btn-primary" onClick={()=>{ setForm(blank); setSaveError(""); setShowAdd(true); }}><UserPlus size={15}/> Add user</button>
          </div>
        )}
      </div>

      {tab === "access" && <ModuleAccessPage state={state} dispatch={dispatch} />}
      {tab === "approval" && <ApprovalWorkflowPage state={state} dispatch={dispatch} role={role} />}

      {tab === "users" && <>
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {pg.pageRows.map((e, i) => (
          <div key={e.id} className="agw-card row-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap", ...(e.active === false ? { opacity:0.6 } : {}) }}>
            <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
            <span className="avatar" style={{ flexShrink:0 }}>{e.initials}</span>
            <div style={{ flex:"1 1 180px", minWidth:0, fontSize:13.5, fontWeight:500, whiteSpace:"nowrap" }}>{e.name}</div>
            <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>{e.roles.map(r=><span key={r} className="pill">{ROLE_LABEL[r]}</span>)}</div>
            <Stamp tone={e.category==="Management" ? "gold" : e.category==="Guest" ? "info" : "neutral"}>{e.category||"Staff"}</Stamp>
            <span style={{ fontSize:12.5 }}>{e.dept}</span>
            {e.active === false ? <Stamp tone="neutral">Deactivated</Stamp> : <Stamp tone="success">Active</Stamp>}
            <span style={{ display:"flex", gap:6, alignItems:"center", marginLeft:"auto" }}>
              <button className="btn btn-sm" onClick={()=>dispatch({type:"TOGGLE_USER_ACTIVE", id:e.id})}>{e.active===false ? "Reactivate" : "Deactivate"}</button>
              <RowActions onEdit={()=>openEdit(e)} onRemove={()=>setRemoveUser(e)} />
            </span>
          </div>
        ))}
        <PaginationBar {...pg} />
      </div>
      </>}

      {(showAdd || editUser) && (
        <Modal title={editUser ? `Edit ${editUser.name}` : "Add user"} sub="A user can hold more than one role." onClose={closeModal}>
          <div className="row2">
            <div className="field"><label>Full name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} /></div>
            <div className="field"><label>Initials</label><input maxLength={2} value={form.initials} onChange={e=>setForm({...form,initials:e.target.value.toUpperCase()})} /></div>
          </div>
          <div className="row2">
            <div className="field"><label>Email (required to log in)</label><input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="name@addressgateway.com" /></div>
            <div className="field"><label>{editUser ? "Reset password (optional)" : "Password (optional)"}</label><input type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} placeholder={editUser ? "Leave blank to keep current" : "Leave blank for default: ChangeMe123!"} /></div>
          </div>
          <div className="row2">
            <div className="field"><label>Department</label><input value={form.dept} onChange={e=>setForm({...form,dept:e.target.value})} /></div>
            <div className="field"><label>Designation (job title)</label><input value={form.designation} onChange={e=>setForm({...form,designation:e.target.value})} placeholder="e.g. Senior Sales Executive" /></div>
          </div>
          <div className="field">
            <label>Category</label>
            <select value={form.category} onChange={e=>setForm({...form,category:e.target.value, listAsEmployee: e.target.value==="Guest" ? false : form.listAsEmployee})}>
              <option value="Staff">Staff</option>
              <option value="Management">Management</option>
              <option value="Guest">Guest</option>
            </select>
            {form.category === "Management" && <div className="side-note" style={{marginTop:6}}>Management users don't show up as assignees for Job Cards, Tasks, or Lead Assignment.</div>}
            {form.category === "Guest" && <div className="side-note" style={{marginTop:6}}>Guests don't show up as assignees either, and default to not being listed in HR's Employee directory below.</div>}
          </div>
          <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, marginTop:4, marginBottom:10 }}>
            <input type="checkbox" checked={form.listAsEmployee} onChange={e=>setForm({...form,listAsEmployee:e.target.checked})} />
            List in HR's Employee directory
          </label>
          {!form.listAsEmployee && <div className="side-note" style={{marginTop:-6, marginBottom:10}}>Unticked: this login won't appear in HR's Team, Attendance, or Payroll lists — use this for accounts that aren't really staff (a vendor or system login). It can still sign in and hold roles as normal.</div>}
          <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, marginTop:4, marginBottom:10 }}>
            <input type="checkbox" checked={form.payrollExempt} onChange={e=>setForm({...form,payrollExempt:e.target.checked})} />
            Exclude from Payroll (paid on the Sales Incentive model, not a fixed salary)
          </label>
          {form.payrollExempt && <div className="side-note" style={{marginTop:-6, marginBottom:10}}>Ticked: this person won't appear on the monthly Payroll report at all. They still show up normally in Team and Attendance.</div>}
          <div className="row2">
            <div className="field"><label>Join date</label><input type="date" value={form.joinedDate} onChange={e=>setForm({...form,joinedDate:e.target.value})} /></div>
            <div className="field"><label>Date of birth</label><input type="date" value={form.dateOfBirth} onChange={e=>setForm({...form,dateOfBirth:e.target.value})} /></div>
          </div>
          <div className="field">
            <label>Roles</label>
            <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
              {Object.entries(ROLE_LABEL).map(([k,v]) => (
                <label key={k} style={{ display:"flex", alignItems:"center", gap:8, fontSize:13 }}>
                  <input type="checkbox" checked={form.roles.includes(k)} onChange={()=>toggleRole(k)} /> {v}
                </label>
              ))}
            </div>
          </div>
          {saveError && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8 }}>
            <button className="btn" onClick={closeModal}>Cancel</button>
            <button className="btn btn-primary" disabled={saving || !form.name || form.roles.length===0 || (!editUser && !form.email)} onClick={handleSave}>
              {saving ? "Saving…" : editUser ? "Save changes" : "Add user"}
            </button>
          </div>
        </Modal>
      )}

      {removeUser && <ConfirmModal title={`Remove ${removeUser.name}?`} body="This permanently deletes the user account. Consider Deactivate instead if you might need this account again." onConfirm={()=>dispatch({type:"DELETE_USER", id:removeUser.id})} onClose={()=>setRemoveUser(null)} />}
    </div>
  );
}

// Drives real approvals (quotation discounts, job card sign-off, leave and punch requests) — see
// requireRoleOrApprovalTypeDesignation on the backend. Each approval type gets its own flat list
// of assigned approver designations, independent of the others. Existing role-based approvals
// (Sales Manager, Accounts, HR, Admin) keep working untouched; this only adds designation-based
// routing on top, and only once a type actually has designations assigned here.
function ApprovalWorkflowPage({ state, dispatch, role }) {
  const canEdit = ["super_admin","admin"].includes(role);
  const types = state.approvalTypes || [];
  const allDesignations = [...new Set(state.employees.map(e => e.designation).filter(Boolean))].sort();

  const toggleDesignation = (type, designation) => {
    const current = type.approverDesignations || [];
    const next = current.includes(designation) ? current.filter(d => d !== designation) : [...current, designation];
    dispatch({ type:"SET_APPROVAL_TYPE_APPROVERS", key: type.key, approverDesignations: next });
  };

  return (
    <div>
      <div className="agw-card" style={{ marginBottom: 18 }}>
        <strong style={{ fontSize:14 }}>Approval Process Workflow</strong>
        <p className="modal-sub">
          {canEdit
            ? "For each approval type, pick which designations are allowed to approve it — on top of the built-in role-based approvers, which always keep working regardless."
            : "Who can approve each type of request. Only Super Admin / Admin can edit this."}
        </p>
      </div>

      <div className="agw-card" style={{ padding: 0 }}>
        <table className="agw-table">
          <thead><tr><th>Approval type</th><th>Built-in approvers</th><th>Assigned designations</th></tr></thead>
          <tbody>
            {types.map(t => (
              <tr key={t.key}>
                <td style={{ fontWeight:500 }}>{t.label}</td>
                <td style={{ fontSize:12.5, color:"var(--ink-soft)" }}>{t.builtInRoles.join(", ")}</td>
                <td>
                  <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom: canEdit ? 8 : 0 }}>
                    {(t.approverDesignations || []).length === 0
                      ? <span style={{ fontSize:12, color:"var(--ink-soft)" }}>None assigned</span>
                      : t.approverDesignations.map(d => <span key={d} className="pill">{d}</span>)}
                  </div>
                  {canEdit && (
                    <details>
                      <summary style={{ fontSize:12, color:"var(--brand)", cursor:"pointer" }}>Edit</summary>
                      <div style={{ display:"flex", flexDirection:"column", gap:4, marginTop:8, maxHeight:160, overflowY:"auto" }}>
                        {allDesignations.map(d => (
                          <label key={d} style={{ display:"flex", alignItems:"center", gap:8, fontSize:12.5 }}>
                            <input type="checkbox" checked={(t.approverDesignations || []).includes(d)} onChange={()=>toggleDesignation(t, d)} /> {d}
                          </label>
                        ))}
                      </div>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Explicit, per-user page access — replaces role-array matching against NAV items as the source
// of truth for what a user's sidebar shows (see visibleNav) and, for View, what the backend
// actually allows (requireModuleView in src/middleware/roles.js). Doesn't touch users.roles —
// roles keep driving backend ownership-scoping and every other business-logic branch exactly as
// before; this only answers "which pages does this specific person get," directly, without
// reasoning through which of their (possibly several) roles happens to grant what.
// Deduped by moduleKey (falling back to key when an item doesn't declare one) — the Customer &
// KYC sidebar section is three separate nav entries (Address Gateway/Others/All Customers) that
// all share one underlying "customers" permission, so they collapse to a single grid row here
// instead of three redundant toggles that would fight over the same grant.
const MODULE_ACCESS_ITEMS = (() => {
  const seen = new Map();
  for (const g of NAV) for (const i of g.items) {
    if (i.roles === "all") continue;
    const modKey = i.moduleKey || i.key;
    if (!seen.has(modKey)) seen.set(modKey, { key: modKey, label: i.moduleLabel || i.label, icon: i.icon });
  }
  return [...seen.values()];
})();

function ModuleAccessPage({ state, dispatch }) {
  const [userId, setUserId] = useState("");
  const [grid, setGrid] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);

  const loadFor = async (id) => {
    setUserId(id);
    setSaved(false);
    setSaveError("");
    setGrid(null);
    if (!id) return;
    setLoading(true);
    try {
      setGrid(await api.users.permissions(id));
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't load — please try again.");
    } finally {
      setLoading(false);
    }
  };

  const toggle = (moduleKey, field) => {
    // Tolerates a module the server's grid doesn't list (older backend / a new nav item not yet
    // added to its MODULES list) — indexing g[moduleKey] directly used to throw inside this state
    // updater and blank the whole app.
    setGrid(g => ({ ...g, [moduleKey]: { ...(g[moduleKey] || {}), [field]: !g[moduleKey]?.[field] } }));
    setSaved(false);
  };

  const save = async () => {
    setSaving(true);
    setSaveError("");
    try {
      await dispatch({ type:"SET_USER_MODULE_PERMISSIONS", userId, grid });
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  const selectedUser = state.employees.find(e => e.id === userId);
  const selectedIsAdmin = selectedUser && ADMIN_LIKE.some(r => selectedUser.roles.includes(r));

  return (
    <div>
      <div className="agw-card" style={{ marginBottom: 18 }}>
        <strong style={{ fontSize:14 }}>Module Access</strong>
        <p className="modal-sub">Exactly which pages this person can see and use — set directly per person, not derived from their roles. Dashboard, Tasks, Incentives, HR, Attendance, Knowledge Base, Reports and Notifications are always visible to everyone and aren't listed here. Admin-tier users always see every module and don't need a grid.</p>
        <div className="field" style={{ maxWidth: 320, marginTop: 10, marginBottom:0 }}>
          <label>User</label>
          <select value={userId} onChange={e=>loadFor(e.target.value)}>
            <option value="">Select a user…</option>
            {state.employees.filter(e => e.active !== false).slice().sort((a,b)=>a.name.localeCompare(b.name)).map(e => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
        </div>
        {selectedIsAdmin && (
          <div className="side-note" style={{marginTop:10}}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{selectedUser.name} is Admin-tier — they see every module regardless of this grid.</div>
        )}
      </div>

      {loading && <div className="agw-card">Loading…</div>}

      {grid && !loading && (
        <div className="agw-card" style={{ padding: 0 }}>
          <table className="agw-table">
            <thead><tr><th>Module</th><th style={{textAlign:"center"}}>View</th><th style={{textAlign:"center"}}>Add</th><th style={{textAlign:"center"}}>Edit</th><th style={{textAlign:"center"}}>Delete</th></tr></thead>
            <tbody>
              {MODULE_ACCESS_ITEMS.map(m => (
                <tr key={m.key}>
                  <td style={{ display:"flex", alignItems:"center", gap:8 }}><m.icon size={14} style={{color:"var(--ink-soft)"}}/>{m.label}</td>
                  {["canView","canAdd","canEdit","canDelete"].map(field => (
                    <td key={field} style={{textAlign:"center"}}
                      title={m.key === "quotations" && field === "canEdit" ? "Also lets this person approve and revise their OWN quotations without a Sales Manager/Admin." : undefined}>
                      <input type="checkbox" checked={!!grid[m.key]?.[field]} onChange={()=>toggle(m.key, field)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {saveError && <div className="side-note" style={{ color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      {grid && !loading && (
        <div style={{ display:"flex", justifyContent:"flex-end", alignItems:"center", gap:10, marginTop: 14 }}>
          {saved && <span style={{fontSize:12.5,color:"var(--success)"}}>Saved</span>}
          <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* CHECKLIST TEMPLATES (ADMIN)                                             */
/* ---------------------------------------------------------------------- */

function TemplatesPage({ state, dispatch, glassTheme }) {
  const [service, setService] = useState(SERVICES[0]);
  const [steps, setSteps] = useState(state.checklistTemplates[SERVICES[0]] || []);
  const [newStep, setNewStep] = useState("");
  const [showNewService, setShowNewService] = useState(false);
  const [newServiceName, setNewServiceName] = useState("");

  const switchService = (s) => { setService(s); setSteps(state.checklistTemplates[s] || []); };

  return (
    <div className={`agw-grid ${glassTheme ? "theme-glass-page" : ""}`} style={{ gridTemplateColumns: "220px 1fr" }}>
      <div className="agw-card" style={{ padding: 8 }}>
        {state.services.map(s => (
          <button key={s} className={`agw-nav-item`} style={{ color: s===service?"var(--brand)":"var(--ink)", background: s===service?"var(--brand-tint)":"transparent", marginBottom: 4 }} onClick={()=>switchService(s)}>{s}</button>
        ))}
        {showNewService ? (
          <div style={{ padding:8 }}>
            <input autoFocus value={newServiceName} onChange={e=>setNewServiceName(e.target.value)} placeholder="New service name" style={{ width:"100%", marginBottom:6 }} />
            <div style={{ display:"flex", gap:6 }}>
              <button className="btn btn-sm btn-primary" disabled={!newServiceName.trim()} onClick={()=>{ dispatch({type:"ADD_SERVICE_OPTION", name:newServiceName.trim()}); switchService(newServiceName.trim()); setNewServiceName(""); setShowNewService(false); }}>Add</button>
              <button className="btn btn-sm" onClick={()=>{ setShowNewService(false); setNewServiceName(""); }}>Cancel</button>
            </div>
          </div>
        ) : (
          <button className="agw-nav-item" style={{ color:"var(--brand)" }} onClick={()=>setShowNewService(true)}><Plus size={14}/> Add service</button>
        )}
      </div>
      <div className="agw-card">
        <strong style={{ fontSize: 14 }}>{service}</strong>
        <p className="modal-sub">Steps here become the default checklist on every new job card for this service.</p>
        {steps.map((s,i) => (
          <div className="checklist-item" key={i}>
            <span className="checkbox"><Check size={12} style={{opacity:.2}}/></span>
            <span style={{ flex:1 }}>{s}</span>
            <button className="btn btn-ghost btn-sm" onClick={()=>setSteps(steps.filter((_,idx)=>idx!==i))}><X size={13}/></button>
          </div>
        ))}
        <div style={{ display:"flex", gap:8, marginTop: 10 }}>
          <input style={{ flex:1, border:"1px solid var(--hair)", borderRadius:10, padding:"8px 10px", fontSize:13.5 }} placeholder="Add a checklist step" value={newStep} onChange={e=>setNewStep(e.target.value)} />
          <button className="btn btn-sm" onClick={()=>{ if(newStep){ setSteps([...steps,newStep]); setNewStep(""); } }}>Add</button>
        </div>
        <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={()=>dispatch({type:"UPDATE_CHECKLIST_TEMPLATE", service, steps})}>Save template</button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* EMAIL TEMPLATES                                                         */
/* ---------------------------------------------------------------------- */

// Every email the app sends or helps compose, in one editable place — the fully automated
// reminders (no human in the loop, sent straight by a cron job) and the staff-composed defaults
// (pre-fill a modal/mailto link a person reviews before actually sending) alike.
function EmailTemplatesPage({ state, dispatch, glassTheme }) {
  const automated = state.emailTemplates.filter(t => AUTOMATED_EMAIL_KEYS.includes(t.key));
  const staffComposed = state.emailTemplates.filter(t => !AUTOMATED_EMAIL_KEYS.includes(t.key));
  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <p className="modal-sub" style={{ marginBottom: 18 }}>
        {"{{placeholder}}"} tokens get filled in automatically when each email actually sends — leave them exactly as shown if you want that value included.
      </p>
      {state.emailTemplates.length === 0 ? (
        <Empty icon={Mail} text="No email templates found." />
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:24 }}>
          <div>
            <strong style={{ fontSize:13.5, textTransform:"uppercase", letterSpacing:".03em", color:"var(--ink-soft)" }}>Automated reminders</strong>
            <div className="agw-grid" style={{ gridTemplateColumns:"1fr 1fr", gap:14, marginTop:10 }}>
              {automated.map(t => <EmailTemplateCard key={t.key} tpl={t} dispatch={dispatch} />)}
            </div>
          </div>
          <div>
            <strong style={{ fontSize:13.5, textTransform:"uppercase", letterSpacing:".03em", color:"var(--ink-soft)" }}>Staff-composed defaults</strong>
            <div className="modal-sub" style={{ marginTop:2, marginBottom:10 }}>Pre-fills the email modal — staff still review and can edit before sending.</div>
            <div className="agw-grid" style={{ gridTemplateColumns:"1fr 1fr", gap:14 }}>
              {staffComposed.map(t => <EmailTemplateCard key={t.key} tpl={t} dispatch={dispatch} />)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const AUTOMATED_EMAIL_KEYS = ["cheque_deposit", "software_renewal", "lead_followup"];

function EmailTemplateCard({ tpl, dispatch }) {
  const [subject, setSubject] = useState(tpl.subject);
  const [body, setBody] = useState(tpl.body);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = subject !== tpl.subject || body !== tpl.body;

  const save = async () => {
    setSaving(true); setError("");
    try { await dispatch({ type:"UPDATE_EMAIL_TEMPLATE", key: tpl.key, payload: { subject, body } }); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Couldn't save — please try again."); }
    finally { setSaving(false); }
  };

  return (
    <div className="agw-card">
      <strong style={{ fontSize:14 }}>{tpl.label}</strong>
      {tpl.placeholders.length > 0 && (
        <div style={{ display:"flex", flexWrap:"wrap", gap:5, marginTop:8 }}>
          {tpl.placeholders.map(p => <span key={p} className="pill mono" style={{ fontSize:10.5 }}>{`{{${p}}}`}</span>)}
        </div>
      )}
      <div className="field" style={{ marginTop:10 }}><label>Subject</label><input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="(no subject)" /></div>
      <div className="field"><label>Message</label><textarea rows={6} value={body} onChange={e=>setBody(e.target.value)} /></div>
      {error && <div className="side-note" style={{ color:"var(--danger)", marginBottom:10 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{error}</div>}
      <button className="btn btn-primary btn-sm" disabled={!dirty || saving} onClick={save}>{saving ? "Saving…" : "Save"}</button>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* NOTIFICATIONS                                                           */
/* ---------------------------------------------------------------------- */

function NotificationsPage({ state, dispatch, myNotifs, glassTheme }) {
  const [emailFor, setEmailFor] = useState(null);
  const [permission, setPermission] = useState(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
  const iconFor = (type) => type==="expiry" ? { icon: CalendarClock, tone:"warning" }
    : type==="job" ? { icon: ClipboardList, tone:"info" }
    : type==="accounts" ? { icon: CircleDollarSign, tone:"gold" }
    : type==="approval" ? { icon: ShieldCheck, tone:"info" }
    : type==="task_assigned" ? { icon: ListChecks, tone:"info" }
    : type==="task_approval" ? { icon: ShieldCheck, tone:"info" }
    : type==="lead_assigned" ? { icon: UserPlus, tone:"info" }
    : type==="lead_sla" ? { icon: AlertTriangle, tone:"danger" }
    : type==="lead_followup" ? { icon: CalendarClock, tone:"warning" }
    : type==="todo_reminder" ? { icon: Clock, tone:"warning" }
    : type==="cheque_deposit" ? { icon: Landmark, tone:"warning" }
    : type==="software_renewal" ? { icon: Landmark, tone:"info" }
    : type==="system_update" ? { icon: Star, tone:"gold" }
    : { icon: Ban, tone:"danger" };

  const audienceLabel = (aud) => aud.map(a => ROLE_LABEL[a] || state.employees.find(e=>e.id===a)?.name || a).join(", ");

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
    <div className="agw-card">
      {permission === "default" && (
        <div className="side-note" style={{ marginTop:0, display:"flex", justifyContent:"space-between", alignItems:"center", gap:10, flexWrap:"wrap" }}>
          <span><Bell size={13} style={{verticalAlign:-2,marginRight:4}}/>Get notified on this device the moment something new comes in — no need to keep this tab open.</span>
          <button className="btn btn-sm btn-primary" onClick={()=>Notification.requestPermission().then(setPermission)}>Enable notifications</button>
        </div>
      )}
      {permission === "denied" && (
        <div className="side-note" style={{ marginTop:0 }}><Ban size={13} style={{verticalAlign:-2,marginRight:4}}/>Notifications are blocked for this site — enable them in your browser's site settings to get alerts here without opening the app.</div>
      )}
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom: 8 }}>
        <div style={{fontSize:12,color:"var(--ink-soft)"}}><Mail size={12} style={{verticalAlign:-2,marginRight:4}}/>Also sent by email for this account</div>
        <button className="btn btn-sm btn-ghost" onClick={()=>dispatch({type:"MARK_ALL_READ"})}>Mark all read</button>
      </div>
      {myNotifs.length === 0 ? <Empty icon={Bell} text="You're all caught up." /> : myNotifs.map(n => {
        const { icon: Icon, tone } = iconFor(n.type);
        return (
          <div key={n.id} className={`notif-item ${!n.read ? "notif-unread":""}`}>
            <div className="notif-icon" style={{ background: `var(--${tone}-tint)`, color: `var(--${tone})` }}><Icon size={15}/></div>
            <div style={{ flex:1, cursor:"pointer" }} onClick={()=>dispatch({type:"MARK_NOTIF_READ", id:n.id})}>
              <div style={{ fontSize:13.5, fontWeight: n.read?400:600 }}>{n.title}</div>
              <div style={{ fontSize:12.5, color:"var(--ink-soft)", marginTop:2 }}>{n.body}</div>
              <div style={{ fontSize:11, color:"var(--ink-soft)", marginTop:4 }}>{fmtDate(n.createdAt)}{n.emailSent && <> · <Mail size={11} style={{verticalAlign:-2}}/> Emailed {fmtDate(n.emailedAt)}</>}</div>
            </div>
            <button className="btn btn-sm btn-ghost" onClick={(e)=>{ e.stopPropagation(); setEmailFor(n); }}>
              {n.emailSent ? <><BadgeCheck size={13}/> Emailed</> : <><Mail size={13}/> Send email</>}
            </button>
            {!n.read && <span style={{width:8,height:8,borderRadius:"50%",background:"var(--brand)",marginTop:5,flexShrink:0}}/>}
          </div>
        );
      })}

      {emailFor && (
        <Modal title="Send email" sub="Review the content before sending." onClose={()=>setEmailFor(null)} width={520}>
          <div className="field"><label>To</label><input value={audienceLabel(emailFor.audience)} disabled style={{ background:"var(--page)" }} /></div>
          <div className="field"><label>Subject</label><input value={emailFor.title} disabled style={{ background:"var(--page)" }} /></div>
          <div className="field"><label>Message</label>
            <div style={{ border:"1px solid var(--hair)", borderRadius:10, padding:"10px 12px", fontSize:13, lineHeight:1.6, background:"var(--page)" }}>
              {emailFor.body}
            </div>
          </div>
          <div className="side-note" style={{ marginTop:0 }}>Check the recipient and wording above — this can't be unsent once you confirm.</div>
          <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
            <button className="btn" onClick={()=>setEmailFor(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={()=>{ dispatch({type:"MARK_NOTIF_EMAILED", id:emailFor.id, title:emailFor.title}); setEmailFor(null); }}><Mail size={14}/> Confirm & send</button>
          </div>
        </Modal>
      )}
    </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* SETTINGS                                                                */
/* ---------------------------------------------------------------------- */

function SettingsPage({ state, dispatch, setPage, glassTheme, userId }) {
  const enabled = state.appSettings.emailNotificationsEnabled;
  const [backingUp, setBackingUp] = useState(false);
  const [backupError, setBackupError] = useState("");

  // Face ID / fingerprint unlock — per-device, not a server setting (see faceLock.js), so this
  // reads/writes this browser's own localStorage rather than dispatching to the backend.
  const me = state.employees.find(e => e.id === userId);
  const [faceLockOn, setFaceLockOn] = useState(() => isFaceLockEnabled(userId));
  const [faceLockBusy, setFaceLockBusy] = useState(false);
  const [faceLockError, setFaceLockError] = useState("");
  const [biometricSupported, setBiometricSupported] = useState(null);
  useEffect(() => { isBiometricAvailable().then(setBiometricSupported); }, []);
  const toggleFaceLock = async () => {
    setFaceLockError("");
    if (faceLockOn) { disableFaceLock(userId); setFaceLockOn(false); return; }
    setFaceLockBusy(true);
    try {
      await enableFaceLock(userId, me?.name);
      setFaceLockOn(true);
    } catch (err) {
      setFaceLockError(err?.message || "Couldn't set up Face ID / fingerprint unlock on this device.");
    } finally {
      setFaceLockBusy(false);
    }
  };

  const handleBackup = async () => {
    setBackingUp(true);
    setBackupError("");
    try {
      const blob = await api.settings.downloadBackup();
      downloadBlob(`smartcrm-backup-${daysFromNow(0)}.sql`, blob);
    } catch (err) {
      setBackupError(err instanceof ApiError ? err.message : "Couldn't generate a backup — please try again.");
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined} style={{ display:"flex", flexDirection:"column", gap:18, maxWidth: 560 }}>
      <div className="agw-card">
        <strong style={{ fontSize:14 }}>Email sending</strong>
        <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, marginTop:10 }}>
          <input type="checkbox" checked={enabled} onChange={(e)=>dispatch({type:"UPDATE_APP_SETTINGS", payload:{ emailNotificationsEnabled: e.target.checked }})} />
          Send emails (notifications, data manager outreach, etc.)
        </label>
        <div className="side-note" style={{ marginTop:10 }}>
          Turning this off stops all outgoing emails except password-reset codes — those always send, so nobody ever gets locked out of their account.
        </div>
      </div>

      <div className="agw-card">
        <strong style={{ fontSize:14 }}><Fingerprint size={14} style={{verticalAlign:-2,marginRight:6}}/>Face ID / fingerprint unlock</strong>
        <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, marginTop:10 }}>
          <input type="checkbox" checked={faceLockOn} disabled={faceLockBusy || biometricSupported === false} onChange={toggleFaceLock} />
          {faceLockBusy ? "Setting up…" : "Skip the password on this device — unlock with Face ID or your fingerprint instead"}
        </label>
        {faceLockError && <div className="side-note" style={{ borderColor:"var(--danger)", color:"var(--danger)", marginTop:10 }}>{faceLockError}</div>}
        <div className="side-note" style={{ marginTop:10 }}>
          {biometricSupported === false
            ? "This browser/device doesn't support Face ID or fingerprint unlock."
            : "This only applies to this device and browser — set it up again on any other phone or tablet you sign in from. Your password still works everywhere, and you can turn this off anytime."}
        </div>
      </div>

      <div className="agw-card">
        <strong style={{ fontSize:14 }}>Templates</strong>
        <div className="modal-sub" style={{ marginTop:4, marginBottom:12 }}>
          Manage the reusable starting points used elsewhere in the app.
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 12px", border:"1px solid var(--hair)", borderRadius:10 }}>
            <div>
              <div style={{ fontSize:13, fontWeight:500 }}><Files size={13} style={{verticalAlign:-2,marginRight:6}}/>Quotation Templates</div>
              <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:2 }}>A reusable starting point for each service's quotation.</div>
            </div>
            <button className="btn btn-sm" onClick={()=>setPage("quotationTemplates")}>Manage <ChevronRight size={14}/></button>
          </div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 12px", border:"1px solid var(--hair)", borderRadius:10 }}>
            <div>
              <div style={{ fontSize:13, fontWeight:500 }}><ListChecks size={13} style={{verticalAlign:-2,marginRight:6}}/>Checklist Templates</div>
              <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:2 }}>Default job card checklist steps, per service.</div>
            </div>
            <button className="btn btn-sm" onClick={()=>setPage("templates")}>Manage <ChevronRight size={14}/></button>
          </div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 12px", border:"1px solid var(--hair)", borderRadius:10 }}>
            <div>
              <div style={{ fontSize:13, fontWeight:500 }}><Mail size={13} style={{verticalAlign:-2,marginRight:6}}/>Email Templates</div>
              <div style={{ fontSize:11.5, color:"var(--ink-soft)", marginTop:2 }}>Subject/body for every automated reminder and staff-composed email.</div>
            </div>
            <button className="btn btn-sm" onClick={()=>setPage("emailTemplates")}>Manage <ChevronRight size={14}/></button>
          </div>
        </div>
      </div>

      <div className="agw-card">
        <strong style={{ fontSize:14 }}>Data backup</strong>
        <div className="modal-sub" style={{ marginTop:4 }}>
          Downloads a complete, restorable SQL dump of the entire database — every table, every row — as of right now.
        </div>
        {backupError && <div className="side-note" style={{ color:"var(--danger)", marginTop:10 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{backupError}</div>}
        <button className="btn btn-primary" style={{ marginTop:12 }} disabled={backingUp} onClick={handleBackup}>
          <Download size={14}/> {backingUp ? "Generating…" : "Download backup now"}
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* REPORTS                                                                 */
/* ---------------------------------------------------------------------- */

const REPORT_TABS = [
  { key:"salesReport", label:"Sales Report" },
  { key:"volume", label:"Business Volume" },
  { key:"salespeople", label:"Sales by Person" },
  { key:"collections", label:"Collections" },
  { key:"customers", label:"Customers" },
  { key:"auditing", label:"Auditing Required" },
  { key:"users", label:"User Base" },
  { key:"hr", label:"Attendance & HR" },
  { key:"incentives", label:"Incentives" },
  { key:"operations", label:"Operations" },
  { key:"tasks", label:"Employee Tasks" },
  { key:"salesDailyTasks", label:"Sales Daily Tasks" },
  { key:"leadPerformance", label:"Lead Performance" },
  { key:"attendanceHours", label:"Attendance" },
];

// Admin-tier, Sales Manager, and Accounts already had full company-wide Reports access before
// Reports opened to every role — they keep it, since they manage/oversee a team or the whole
// company's finances. Viewer and Executive are pure-oversight roles with no owned data of their
// own, so scoping them to "their own" would just show them nothing — they stay full-access too,
// consistent with why those roles exist. Everyone else (Sales Exec, Ops Manager, Ops Member, HR,
// Data Manager, Lead Manager) sees only their own contributions in every report.
const FULL_REPORT_ACCESS_ROLES = [...ADMIN_LIKE, "sales_manager", "accounts", "viewer", "executive"];

// Multi-select "salespeople" filter — shown only on reports with a salesperson dimension
// (Business Volume, Sales by Person, Sales Daily Tasks, Lead Performance). Empty selection means
// "everyone", matching how the underlying reports behaved before this filter existed.
const SALES_FILTER_TABS = ["salesReport", "volume", "salespeople", "salesDailyTasks", "leadPerformance"];
function SalesPeopleFilter({ people, selected, setSelected }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);
  const toggle = (id) => setSelected(sel => sel.includes(id) ? sel.filter(x=>x!==id) : [...sel, id]);
  const label = selected.length === 0 ? "All salespeople"
    : selected.length === 1 ? (people.find(p=>p.id===selected[0])?.name || "1 selected")
    : `${selected.length} salespeople`;

  return (
    <div ref={ref} style={{ position:"relative" }}>
      <button type="button" className="btn btn-sm btn-ghost" onClick={()=>setOpen(o=>!o)}>
        <Users size={13}/> {label} <ChevronDown size={13}/>
      </button>
      {open && (
        <div className="agw-card" style={{ position:"absolute", top:"100%", right:0, marginTop:4, zIndex:50, width:230, maxHeight:300, overflowY:"auto", padding:8 }}>
          <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6, gap:6 }}>
            <button type="button" className="btn btn-sm btn-ghost" onClick={()=>setSelected([])}>Clear</button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={()=>setSelected(people.map(p=>p.id))}>Select all</button>
          </div>
          {people.length === 0 && <div style={{ fontSize:12, color:"var(--ink-soft)", padding:"4px 2px" }}>No salespeople configured.</div>}
          {people.map(p => (
            <label key={p.id} style={{ display:"flex", alignItems:"center", gap:8, padding:"4px 2px", fontSize:13, cursor:"pointer" }}>
              <input type="checkbox" checked={selected.includes(p.id)} onChange={()=>toggle(p.id)} />
              {p.name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function ReportsPage({ state, dispatch, role, userId, glassTheme }) {
  const [tab, setTab] = useState("volume");
  const [salesFilter, setSalesFilter] = useState([]);
  const { period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo, range } = usePeriod("month");

  // Scoped once here (not inside each report component) so every tab automatically only ever sees
  // "their own" data for a restricted role — the report components themselves are unchanged, they
  // just receive a pre-filtered `state`. Deliberately separate from each entity's own module-level
  // visibility rules elsewhere in the app (e.g. an Ops Manager still manages every Job Card on the
  // actual Job Cards page — that's an operational necessity unrelated to this Reports-only scoping).
  const canSeeAllReports = FULL_REPORT_ACCESS_ROLES.includes(role);
  const reportState = canSeeAllReports ? state : (() => {
    const ownedQuotationIds = new Set(state.quotations.filter(q => q.owner === userId).map(q => q.id));
    const ownedSalesOrders = state.salesOrders.filter(so => ownedQuotationIds.has(so.quotationId));
    const ownedSalesOrderIds = new Set(ownedSalesOrders.map(so => so.id));
    return {
      ...state,
      leads: state.leads.filter(l => l.owner === userId),
      deals: state.deals.filter(d => d.owner === userId),
      quotations: state.quotations.filter(q => q.owner === userId),
      salesOrders: ownedSalesOrders,
      invoices: state.invoices.filter(inv => ownedSalesOrderIds.has(inv.salesOrderId)),
      jobCards: state.jobCards.filter(j => (j.assignees || []).includes(userId) || j.createdBy === userId),
      tasks: state.tasks.filter(t => t.assignedTo === userId || t.createdBy === userId),
      // customers is already scoped to "own" server-side (see GET /customers) — every role that
      // isn't in the full-access set only ever receives their own customers to begin with.
      employees: state.employees.filter(e => e.id === userId),
    };
  })();

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div className="side-note" style={{ marginTop:0, marginBottom:16 }}>
        <AlertTriangle size={13} style={{verticalAlign:-2, marginRight:4}}/>All figures are based on Professional Fee quotations and invoices only — Government Fee amounts are pass-through and excluded from every report below.
      </div>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 16, flexWrap:"wrap", gap:10 }}>
        <div className="tabbar" style={{ marginBottom:0, borderBottom:"none" }}>
          {REPORT_TABS.map(t => <button key={t.key} className={`tab ${tab===t.key?"active":""}`} onClick={()=>setTab(t.key)}>{t.label}</button>)}
        </div>
        <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
          {SALES_FILTER_TABS.includes(tab) && (
            <SalesPeopleFilter
              people={reportState.employees.filter(e => e.roles.includes("sales_exec") || e.roles.includes("sales_manager"))}
              selected={salesFilter} setSelected={setSalesFilter} />
          )}
          <PeriodFilter period={period} setPeriod={setPeriod} customFrom={customFrom} setCustomFrom={setCustomFrom} customTo={customTo} setCustomTo={setCustomTo} />
        </div>
      </div>

      {tab === "salesReport" && <SalesReport state={reportState} range={range} periodLabel={PERIODS.find(p=>p.key===period)?.label} salesFilter={salesFilter} />}
      {tab === "volume" && <VolumeReport state={reportState} range={range} salesFilter={salesFilter} />}
      {tab === "salespeople" && <SalesPersonReport state={reportState} range={range} salesFilter={salesFilter} />}
      {tab === "collections" && <CollectionsReport state={reportState} range={range} />}
      {tab === "customers" && <CustomersReport state={reportState} range={range} />}
      {tab === "auditing" && <AuditingReport state={reportState} dispatch={dispatch} />}
      {tab === "users" && <UsersReport state={reportState} range={range} />}
      {tab === "hr" && <AttendanceHRReport state={reportState} range={range} />}
      {tab === "incentives" && <IncentivesReport state={reportState} range={range} />}
      {tab === "operations" && <OperationsReport state={reportState} range={range} />}
      {tab === "tasks" && <EmployeeTasksReport state={reportState} range={range} />}
      {tab === "salesDailyTasks" && <SalesDailyTasksReport state={reportState} range={range} salesFilter={salesFilter} />}
      {tab === "leadPerformance" && <LeadPerformanceReport state={reportState} range={range} salesFilter={salesFilter} />}
      {tab === "attendanceHours" && <AttendanceHoursReport state={reportState} range={range} userId={canSeeAllReports ? undefined : userId} />}
    </div>
  );
}

function ReportKpis({ items }) {
  return (
    <div className="agw-grid" style={{ gridTemplateColumns: `repeat(${items.length},1fr)`, marginBottom: 16 }}>
      {items.map(k => (
        <div className="agw-card" key={k.label}><div className="kpi-label">{k.label}</div><div className="kpi-value disp">{k.value}</div></div>
      ))}
    </div>
  );
}

function ReportTableCard({ title, onExport, onExportExcel, onExportPdf, children, empty, emptyIcon }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 8, flexWrap:"wrap", gap:6 }}>
        <strong style={{ fontSize:13 }}>{title}</strong>
        <div style={{ display:"flex", gap:6 }}>
          {onExport && <button className="btn btn-sm btn-ghost" onClick={onExport}><Download size={13}/> CSV</button>}
          {onExportExcel && <button className="btn btn-sm btn-ghost" onClick={onExportExcel}><Download size={13}/> Excel</button>}
          {onExportPdf && <button className="btn btn-sm btn-ghost" onClick={onExportPdf}><Download size={13}/> PDF</button>}
        </div>
      </div>
      <div className="agw-card" style={{ padding: 0 }}>
        {empty ? <Empty icon={emptyIcon || FileText} text={empty} /> : children}
      </div>
    </div>
  );
}

// Excel/PDF export helpers shared by every report tab (CSV already had exportCSV in ui.jsx).
function exportExcel(filename, headers, rows) {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Report");
  XLSX.writeFile(wb, filename);
}
async function exportPdf(title, subtitle, columns, rows) {
  try {
    const blob = await api.reports.downloadPdf(title, subtitle, columns, rows);
    downloadBlob(`${title.replace(/[^a-z0-9]+/gi, "-")}.pdf`, blob);
  } catch (err) {
    alert(err instanceof ApiError ? err.message : "Couldn't generate the PDF — please try again.");
  }
}

// Only the Professional Fee portion of a quotation counts as business volume — see
// professionalFeeAmount above (handles quotations that mix Professional + Government Fee items).
const quoteAmount = (q) => professionalFeeAmount(q.items, q.orderDiscount, q.feeType, q.orderDiscountType);

function VolumeReport({ state, range, salesFilter = [] }) {
  const dealOwners = new Map(state.deals.map(d => [d.id, d.owner]));
  const ownerOf = (q) => q.owner || (q.dealId ? dealOwners.get(q.dealId) : undefined);

  const quotesInRange = state.quotations.filter(q => q.feeType !== "Government Fee" && inRange(q.createdAt, range));
  const quotes = salesFilter.length ? quotesInRange.filter(q => salesFilter.includes(ownerOf(q))) : quotesInRange;
  const approved = quotes.filter(q => q.status === "Approved");
  const totalQuoted = quotes.reduce((a,q)=>a+quoteAmount(q),0);
  const totalApproved = approved.reduce((a,q)=>a+quoteBusinessVolume(q, state.serviceCosts),0);
  const winRate = quotes.length > 0 ? Math.round((approved.length/quotes.length)*100) : 0;

  const salesUsers = state.employees.filter(e => e.active !== false && (e.roles.includes("sales_exec") || e.roles.includes("sales_manager")));
  const visibleSalesUsers = salesFilter.length ? salesUsers.filter(u => salesFilter.includes(u.id)) : salesUsers;
  const perPerson = visibleSalesUsers.map(owner => {
    const q = quotesInRange.filter(q => ownerOf(q) === owner.id);
    const won = q.filter(x => x.status === "Approved");
    const quotedVal = q.reduce((a,x)=>a+quoteAmount(x),0);
    const approvedVal = won.reduce((a,x)=>a+quoteBusinessVolume(x, state.serviceCosts),0);
    return { owner, count: q.length, quotedVal, approvedVal, winRate: q.length ? Math.round((won.length/q.length)*100) : 0 };
  }).sort((a,b) => b.quotedVal - a.quotedVal);

  return (
    <div>
      <ReportKpis items={[
        { label:"Quotations issued", value: quotes.length },
        { label:"Total quoted value", value: money(totalQuoted) },
        { label:"Approved value", value: money(totalApproved) },
        { label:"Win rate", value: `${winRate}%` },
      ]} />

      <ReportTableCard title="Business volume by salesperson" empty={perPerson.length===0 ? "No sales roles configured yet." : null} emptyIcon={Users}
        onExportExcel={perPerson.length ? ()=>exportExcel("business-volume-by-salesperson.xlsx",
          ["Salesperson","Quotations","Total Quoted (QAR)","Approved Value (QAR)","Win Rate"],
          perPerson.map(r=>[r.owner.name, r.count, r.quotedVal, r.approvedVal, `${r.winRate}%`])) : null}>
        <table className="agw-table">
          <thead><tr><th>Salesperson</th><th>Quotations</th><th>Total quoted</th><th>Approved value</th><th>Win rate</th></tr></thead>
          <tbody>
            {perPerson.map(r => (
              <tr key={r.owner.id}>
                <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{r.owner.initials}</span>{r.owner.name}</span></td>
                <td>{r.count}</td>
                <td className="mono">{money(r.quotedVal)}</td>
                <td className="mono" style={{color:"var(--gold)"}}>{money(r.approvedVal)}</td>
                <td>{r.winRate}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>

      <ReportTableCard title="Professional Fee quotations" empty={quotes.length===0 ? "No Professional Fee quotations in this period." : null}
        onExport={quotes.length ? ()=>exportCSV("business-volume.csv", ["Quotation","Customer","Service","Amount (QAR)","Status","Date"],
          quotes.map(q=>[q.id, q.customer, q.items[0]?.service||"", quoteAmount(q), q.status, fmtDate(q.createdAt)])) : null}
        onExportExcel={quotes.length ? ()=>exportExcel("business-volume.xlsx", ["Quotation","Customer","Service","Amount (QAR)","Status","Date"],
          quotes.map(q=>[q.id, q.customer, q.items[0]?.service||"", quoteAmount(q), q.status, fmtDate(q.createdAt)])) : null}>
        <table className="agw-table">
          <thead><tr><th>Quotation</th><th>Customer</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            {quotes.map(q => (
              <tr key={q.id}>
                <td className="mono">{q.id}</td><td>{q.customer}</td>
                <td className="mono">{money(quoteAmount(q))}</td>
                <td><Stamp tone={statusTone(q.status)}>{q.status}</Stamp></td>
                <td className="mono" style={{fontSize:12}}>{fmtDate(q.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

// "Sales Report" — a downloadable PDF version of the summary+breakdown+invoice-list report
// management already hand-built in Excel: a KPI band, a By-salesperson table, and the full
// invoice list for the period, all in one document. Figures use the same Professional-Fee-only
// definitions already established elsewhere in Reports: "Total sales" is the full invoice amount
// (incl. any Government Fee lines mixed into it), "Collected" is payments received in this period
// on ANY of the scoped invoices — not only ones raised in this period — matching Dashboard/
// CollectionsReport's own "collected in period", and "Balance" is what's still owed on this
// period's own invoices as of right now (also matching CollectionsReport's "outstanding").
function salesReportTotals(periodInvoices, allInvoicesInScope, range) {
  const totalSales = periodInvoices.reduce((a,inv)=>a+inv.amount,0);
  const profFee = periodInvoices.reduce((a,inv)=>a+inv.professionalFeeAmount,0);
  const collected = allInvoicesInScope.reduce((a,inv)=>a+inv.payments.filter(p=>inRange(p.date, range)).reduce((x,p)=>x+p.amount,0),0);
  const balance = periodInvoices.reduce((a,inv)=>a+Math.max(0, inv.professionalFeeAmount - paidTowardProfessionalFee(inv)),0);
  return { invoices: periodInvoices.length, totalSales, profFee, collected, balance, collectedPct: profFee > 0 ? Math.round((collected/profFee)*100) : null };
}

function SalesReport({ state, range, periodLabel, salesFilter = [] }) {
  const [downloading, setDownloading] = useState(null); // null | "all" | an owner id
  // "" = the current scope (all, or whatever the People picker above has filtered to); an owner id
  // downloads that one person's own report directly — a plain sales_exec never sees this (they
  // only ever have themselves in allOwners), so it's effectively Admin/Sales Manager only.
  const [personPick, setPersonPick] = useState("");
  // The period picker's own label ("This Month", "Custom", ...) says which preset is active but
  // not what it actually covers — put the real bounds in the report header too, e.g.
  // "This Month (01 Sep 2026 – 23 Sep 2026)". No bounds at all only for "All Time".
  const periodDetail = range[0] ? `${periodLabel} (${fmtDate(range[0])} – ${fmtDate(range[1])})` : periodLabel;

  const feeInvoices = state.invoices.filter(inv => inv.feeType !== "Government Fee");
  const periodInvoices = feeInvoices.filter(inv => inRange(inv.createdAt, range));

  // Two sources, unioned: the standard sales+admin roster (sales_exec, sales_manager, or any
  // admin-tier role — same eligibility as the quotation's own "Sales person" picker, see e995dc6)
  // so a team member with zero sales still shows at 0, PLUS anyone who has ever actually been
  // credited with a Professional Fee invoice, regardless of role — a quotation's Sales person can
  // be reassigned to literally anyone (Ops/PRO staff included), so restricting this list to a
  // fixed set of roles silently dropped real salespeople out of their own report.
  const roleRoster = state.employees.filter(e => e.active !== false && e.roles.some(r => r === "sales_exec" || r === "sales_manager" || ADMIN_LIKE.includes(r)));
  const creditedNames = new Set(feeInvoices.map(inv => inv.salesPerson).filter(Boolean));
  const creditedOwners = state.employees.filter(e => e.active !== false && creditedNames.has(e.name) && !roleRoster.some(r => r.id === e.id));
  const allOwners = [...roleRoster, ...creditedOwners];
  const owners = salesFilter.length ? allOwners.filter(o => salesFilter.includes(o.id)) : allOwners;
  // Filtered to a subset via the People picker above — a specific salesperson's own report should
  // never include another person's (or nobody's) invoices alongside theirs.
  const scoped = salesFilter.length > 0;
  const scopedNames = new Set(owners.map(o => o.name));
  // Only ever surfaced in the unfiltered, company-wide report — a specific salesperson's report
  // has nothing to say about work nobody has been credited with yet.
  const unassigned = scoped ? [] : periodInvoices.filter(inv => !inv.salesPerson);

  const bySalesPerson = owners.map(o => salesReportTotals(
    periodInvoices.filter(inv => inv.salesPerson === o.name),
    feeInvoices.filter(inv => inv.salesPerson === o.name),
    range
  )).map((totals, i) => ({ owner: owners[i], ...totals })).sort((a,b) => b.totalSales - a.totalSales);

  const scopedPeriodInvoices = scoped ? periodInvoices.filter(inv => scopedNames.has(inv.salesPerson)) : periodInvoices;
  const summary = salesReportTotals(scopedPeriodInvoices, scoped ? feeInvoices.filter(inv => scopedNames.has(inv.salesPerson)) : feeInvoices, range);

  const notes = [];
  if (unassigned.length) notes.push(`${unassigned.length} invoice${unassigned.length===1?" has":"s have"} no sales person recorded: ${unassigned.slice(0,12).map(i=>i.id).join(", ")}${unassigned.length>12?", …":""}.`);
  const noService = scopedPeriodInvoices.filter(inv => !inv.service);
  if (noService.length) notes.push(`${noService.length} invoice${noService.length===1?" has":"s have"} no service set: ${noService.slice(0,12).map(i=>i.id).join(", ")}${noService.length>12?", …":""}.`);

  // scopedPeriodInvoices already includes the unassigned ones whenever unscoped (they're only ever
  // excluded by the scoped branch's salesperson-name filter) — concatenating `unassigned` again
  // here would just list each of them twice.
  const detailInvoices = [...scopedPeriodInvoices].sort((a,b) => new Date(a.createdAt) - new Date(b.createdAt));

  const invoiceRows = (invs) => invs.map(inv => {
    const paid = inv.payments.reduce((a,p)=>a+p.amount,0);
    return { id: inv.id, date: inv.createdAt, customer: inv.customer, salesPerson: inv.salesPerson, service: inv.service,
      total: inv.amount, profFee: inv.professionalFeeAmount, paid, balance: Math.max(0, inv.professionalFeeAmount - paidTowardProfessionalFee(inv)) };
  });

  const scopeLabel = scoped ? (owners.length === 1 ? owners[0].name : `${owners.length} salespeople`) : "All salespeople";

  const download = async (key, filename, payload) => {
    setDownloading(key);
    try {
      const blob = await api.reports.downloadSalesReportPdf(payload);
      downloadBlob(filename, blob);
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Couldn't generate the PDF — please try again.");
    } finally {
      setDownloading(null);
    }
  };
  // Exactly what's on screen right now, so "download" never disagrees with what was just looked at.
  const downloadCurrent = () => download("all", `Sales-Report-${scopeLabel.replace(/[^a-z0-9]+/gi,"-")}.pdf`, {
    title: "Sales Report", subtitle: `${periodDetail} — ${scopeLabel}`, summary,
    bySalesPerson: bySalesPerson.length > 1 ? bySalesPerson.map(r => ({ name: r.owner.name, invoices: r.invoices, totalSales: r.totalSales, profFee: r.profFee, collected: r.collected, balance: r.balance, collectedPct: r.collectedPct })) : undefined,
    notes, invoices: invoiceRows(detailInvoices), showSalesPersonColumn: !scoped || owners.length > 1,
  });
  // One salesperson's own report — computed fresh for any owner, regardless of what the on-screen
  // People filter currently shows, so this works for someone the filter has scoped out too.
  const downloadPerson = (owner) => {
    const invs = periodInvoices.filter(inv => inv.salesPerson === owner.name);
    const totals = salesReportTotals(invs, feeInvoices.filter(inv => inv.salesPerson === owner.name), range);
    download(owner.id, `Sales-Report-${owner.name.replace(/[^a-z0-9]+/gi,"-")}.pdf`, {
      title: "Sales Report", subtitle: `${periodDetail} — ${owner.name}`, summary: totals,
      notes: [], invoices: invoiceRows(invs), showSalesPersonColumn: false,
    });
  };
  // Admin/Sales Manager only (a scoped sales_exec's allOwners is always just themselves) — lets
  // them jump straight to any one person's report from the button up top, not only via that
  // person's own row further down the page.
  const pickedOwner = allOwners.find(o => o.id === personPick);
  const topDownload = () => pickedOwner ? downloadPerson(pickedOwner) : downloadCurrent();
  const topBusy = downloading === (pickedOwner ? pickedOwner.id : "all");
  const topLabel = pickedOwner ? pickedOwner.name : scopeLabel;

  return (
    <div>
      <ReportKpis items={[
        { label:"Invoices", value: summary.invoices },
        { label:"Total sales", value: money(summary.totalSales) },
        { label:"Professional fee", value: money(summary.profFee) },
        { label:"Collected", value: money(summary.collected) },
      ]} />

      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginBottom:12, flexWrap:"wrap" }}>
        {allOwners.length > 1 && (
          <select value={personPick} onChange={e=>setPersonPick(e.target.value)} style={{ maxWidth:230 }}>
            <option value="">{scopeLabel === "All salespeople" ? "All salespeople" : `Current filter — ${scopeLabel}`}</option>
            {allOwners.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        )}
        <button className="btn btn-primary" disabled={topBusy} onClick={topDownload}>
          <Download size={14}/> {topBusy ? "Preparing…" : `Download Sales Report — ${topLabel}`}
        </button>
      </div>

      {notes.length > 0 && (
        <div className="side-note" style={{ marginTop:0 }}>
          <AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>
          {notes.map((n,i) => <div key={i} style={{ marginTop: i ? 4 : 0 }}>{n}</div>)}
        </div>
      )}

      <ReportTableCard title="By salesperson" empty={bySalesPerson.length===0 ? "No sales roles configured yet." : null} emptyIcon={Users}
        onExport={bySalesPerson.length ? ()=>exportCSV("sales-by-person-report.csv",
          ["Salesperson","Invoices","Total sales","Professional fee","Collected","Balance","Collected %"],
          bySalesPerson.map(r=>[r.owner.name, r.invoices, r.totalSales, r.profFee, r.collected, r.balance, r.collectedPct ?? ""])) : null}
        onExportExcel={bySalesPerson.length ? ()=>exportExcel("sales-by-person-report.xlsx",
          ["Salesperson","Invoices","Total sales","Professional fee","Collected","Balance","Collected %"],
          bySalesPerson.map(r=>[r.owner.name, r.invoices, r.totalSales, r.profFee, r.collected, r.balance, r.collectedPct ?? ""])) : null}>
        <table className="agw-table">
          <thead><tr><th>Salesperson</th><th>Invoices</th><th>Total sales</th><th>Professional fee</th><th>Collected</th><th>Balance</th><th>Collected %</th><th></th></tr></thead>
          <tbody>
            {bySalesPerson.map(r => (
              <tr key={r.owner.id}>
                <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{r.owner.initials}</span>{r.owner.name}</span></td>
                <td>{r.invoices}</td>
                <td className="mono">{money(r.totalSales)}</td>
                <td className="mono">{money(r.profFee)}</td>
                <td className="mono">{money(r.collected)}</td>
                <td className="mono" style={{ color: r.balance>0 ? "var(--danger)" : "var(--success)" }}>{money(r.balance)}</td>
                <td>{r.collectedPct==null ? "—" : `${r.collectedPct}%`}</td>
                <td style={{ textAlign:"right" }}>
                  <button className="btn btn-sm btn-ghost" disabled={downloading===r.owner.id || r.invoices===0} onClick={()=>downloadPerson(r.owner)} title={`Download ${r.owner.name}'s report`}>
                    <Download size={13}/> {downloading===r.owner.id ? "…" : "PDF"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>

      <ReportTableCard title="Invoice detail" empty={detailInvoices.length===0 ? "No Professional Fee invoices in this period." : null}
        onExport={detailInvoices.length ? ()=>exportCSV("sales-report-invoices.csv",
          ["Invoice","Date","Customer","Sales person","Service","Total","Professional fee","Paid","Balance"],
          invoiceRows(detailInvoices).map(r=>[r.id, r.date, r.customer, r.salesPerson||"", r.service||"", r.total, r.profFee, r.paid, r.balance])) : null}>
        <table className="agw-table">
          <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Sales person</th><th>Service</th><th>Total</th><th>Prof. fee</th><th>Paid</th><th>Balance</th></tr></thead>
          <tbody>
            {detailInvoices.map(inv => {
              const paid = inv.payments.reduce((a,p)=>a+p.amount,0);
              const balance = Math.max(0, inv.professionalFeeAmount - paidTowardProfessionalFee(inv));
              return (
                <tr key={inv.id}>
                  <td className="mono">{inv.id}</td>
                  <td className="mono" style={{fontSize:12}}>{fmtDate(inv.createdAt)}</td>
                  <td>{inv.customer}</td>
                  <td style={{fontSize:12.5}}>{inv.salesPerson || "—"}</td>
                  <td style={{fontSize:12.5}}>{inv.service || "—"}</td>
                  <td className="mono">{money(inv.amount)}</td>
                  <td className="mono">{money(inv.professionalFeeAmount)}</td>
                  <td className="mono">{money(paid)}</td>
                  <td className="mono" style={{ color: balance>0 ? "var(--danger)" : "var(--success)" }}>{money(balance)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

function SalesPersonReport({ state, range, salesFilter = [] }) {
  const [view, setView] = useState("table");
  const allOwners = state.employees.filter(e => e.active !== false && (e.roles.includes("sales_exec") || e.roles.includes("sales_manager")));
  const owners = salesFilter.length ? allOwners.filter(o => salesFilter.includes(o.id)) : allOwners;

  const rows = owners.map(owner => {
    const leads = state.leads.filter(l => l.owner===owner.id && inRange(l.createdAt, range));
    const allOwnedDealIds = new Set(state.deals.filter(d => d.owner===owner.id).map(d => d.id));
    const deals = state.deals.filter(d => d.owner===owner.id && inRange(d.createdAt, range));
    const dealsWon = deals.filter(d => d.stage==="Won").length;

    const quotes = state.quotations.filter(q => ((q.dealId && allOwnedDealIds.has(q.dealId)) || q.owner===owner.id) && inRange(q.createdAt, range));
    const quoteIds = new Set(quotes.map(q=>q.id));
    const salesOrders = state.salesOrders.filter(so => quoteIds.has(so.quotationId));
    const soIds = new Set(salesOrders.map(so=>so.id));
    const invoices = state.invoices.filter(inv => soIds.has(inv.salesOrderId) && inRange(inv.createdAt, range));

    const businessVolume = quotes.filter(q => q.status==="Approved" && q.feeType!=="Government Fee").reduce((a,q)=>a+quoteBusinessVolume(q, state.serviceCosts),0);
    const invoicedAmount = invoices.reduce((a,inv)=>a+inv.amount,0);
    const collected = invoices.reduce((a,inv)=>a+inv.payments.reduce((x,p)=>x+p.amount,0),0);
    const pendingLeads = leads.filter(l => !["Qualified","Unqualified"].includes(l.status)).length;
    const pendingQuotes = quotes.filter(q => !["Approved","Rejected","Expired"].includes(q.status)).length;

    return { owner, leadsCount: leads.length, pendingLeads, dealsCount: deals.length, dealsWon,
      quotesCount: quotes.length, pendingQuotes, invoicesCount: invoices.length, invoicedAmount, collected, businessVolume };
  }).sort((a,b) => b.businessVolume - a.businessVolume);

  const totals = rows.reduce((a,r) => ({
    leads: a.leads+r.leadsCount, deals: a.deals+r.dealsCount, quotes: a.quotes+r.quotesCount,
    invoices: a.invoices+r.invoicesCount, volume: a.volume+r.businessVolume, pending: a.pending+r.pendingLeads+r.pendingQuotes,
  }), { leads:0, deals:0, quotes:0, invoices:0, volume:0, pending:0 });

  return (
    <div>
      <ReportKpis items={[
        { label:"Salespeople", value: rows.length },
        { label:"Total leads", value: totals.leads },
        { label:"Total business volume", value: money(totals.volume) },
        { label:"Total pending (leads + quotes)", value: totals.pending },
      ]} />

      <div className="tabbar" style={{ marginBottom: 12, borderBottom:"none" }}>
        <button className={`tab ${view==="table"?"active":""}`} onClick={()=>setView("table")}>Table</button>
        <button className={`tab ${view==="chart"?"active":""}`} onClick={()=>setView("chart")}>Chart</button>
      </div>

      {view === "table" ? (
        <ReportTableCard title="Performance by salesperson" empty={rows.length===0 ? "No sales roles configured yet." : null} emptyIcon={Users}
          onExport={rows.length ? ()=>exportCSV("sales-by-person.csv",
            ["Salesperson","Leads","Pending leads","Deals","Deals won","Quotations","Pending quotations","Invoices","Invoiced (QAR)","Collected (QAR)","Business volume (QAR)"],
            rows.map(r=>[r.owner.name, r.leadsCount, r.pendingLeads, r.dealsCount, r.dealsWon, r.quotesCount, r.pendingQuotes, r.invoicesCount, r.invoicedAmount, r.collected, r.businessVolume])) : null}
          onExportExcel={rows.length ? ()=>exportExcel("sales-by-person.xlsx",
            ["Salesperson","Leads","Pending leads","Deals","Deals won","Quotations","Pending quotations","Invoices","Invoiced (QAR)","Collected (QAR)","Business volume (QAR)"],
            rows.map(r=>[r.owner.name, r.leadsCount, r.pendingLeads, r.dealsCount, r.dealsWon, r.quotesCount, r.pendingQuotes, r.invoicesCount, r.invoicedAmount, r.collected, r.businessVolume])) : null}>
          <table className="agw-table">
            <thead><tr><th>Salesperson</th><th>Leads</th><th>Deals</th><th>Quotations</th><th>Invoices</th><th>Business volume</th><th>Pending</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.owner.id}>
                  <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{r.owner.initials}</span>{r.owner.name}</span></td>
                  <td>{r.leadsCount}</td>
                  <td>{r.dealsCount} <span style={{color:"var(--ink-soft)",fontSize:11}}>({r.dealsWon} won)</span></td>
                  <td>{r.quotesCount}</td>
                  <td>{r.invoicesCount}<div style={{fontSize:11,color:"var(--ink-soft)"}}>{money(r.collected)} collected</div></td>
                  <td className="mono" style={{color:"var(--gold)"}}>{money(r.businessVolume)}</td>
                  <td>{(r.pendingLeads+r.pendingQuotes) > 0 ? <Stamp tone="warning">{r.pendingLeads+r.pendingQuotes}</Stamp> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ReportTableCard>
      ) : (
        <div className="agw-card">
          <strong style={{ fontSize:13 }}>{rows.length === 1 ? "My leads, deals & quotations" : "Sales team — leads, deals & quotations"}</strong>
          <div style={{ marginTop:16 }}>
            {rows.length === 0 ? <Empty icon={Users} text="No sales roles configured yet." /> : <SalesPersonBars rows={rows} />}
          </div>
        </div>
      )}
    </div>
  );
}

function CollectionsReport({ state, range }) {
  const invoices = state.invoices.filter(inv => inv.feeType !== "Government Fee" && inRange(inv.createdAt, range));
  const totalInvoiced = invoices.reduce((a,inv)=>a+inv.amount,0);
  const totalPaid = state.invoices.reduce((a,inv) => a + inv.payments.filter(p=>inRange(p.date, range)).reduce((x,p)=>x+p.amount,0), 0);
  const outstanding = invoices.reduce((a,inv) => a + Math.max(0, inv.professionalFeeAmount - paidTowardProfessionalFee(inv)), 0);

  return (
    <div>
      <ReportKpis items={[
        { label:"Invoices raised", value: invoices.length },
        { label:"Total invoiced", value: money(totalInvoiced) },
        { label:"Collected in period", value: money(totalPaid) },
        { label:"Outstanding", value: money(outstanding) },
      ]} />
      <ReportTableCard title="Professional Fee invoices" empty={invoices.length===0 ? "No Professional Fee invoices in this period." : null}
        onExport={invoices.length ? ()=>exportCSV("collections.csv", ["Invoice","Customer","Amount","Professional Fee","Paid","Balance","Status","Date"],
          invoices.map(inv=>{ const paid=inv.payments.reduce((a,p)=>a+p.amount,0); return [inv.id, inv.customer, inv.amount, inv.professionalFeeAmount, paid, Math.max(0, inv.professionalFeeAmount-paidTowardProfessionalFee(inv)), inv.status, fmtDate(inv.createdAt)]; })) : null}
        onExportExcel={invoices.length ? ()=>exportExcel("collections.xlsx", ["Invoice","Customer","Amount","Professional Fee","Paid","Balance","Status","Date"],
          invoices.map(inv=>{ const paid=inv.payments.reduce((a,p)=>a+p.amount,0); return [inv.id, inv.customer, inv.amount, inv.professionalFeeAmount, paid, Math.max(0, inv.professionalFeeAmount-paidTowardProfessionalFee(inv)), inv.status, fmtDate(inv.createdAt)]; })) : null}>
        <table className="agw-table">
          <thead><tr><th>Invoice</th><th>Customer</th><th>Amount</th><th>Professional Fee</th><th>Paid</th><th>Balance</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            {invoices.map(inv => {
              const paid = inv.payments.reduce((a,p)=>a+p.amount,0);
              const balance = Math.max(0, inv.professionalFeeAmount - paidTowardProfessionalFee(inv));
              return (
                <tr key={inv.id}>
                  <td className="mono">{inv.id}</td><td>{inv.customer}</td>
                  <td className="mono">{money(inv.amount)}</td>
                  <td className="mono">{money(inv.professionalFeeAmount)}</td>
                  <td className="mono">{money(paid)}</td>
                  <td className="mono" style={{ color: balance>0 ? "var(--danger)" : "var(--success)" }}>{money(balance)}</td>
                  <td><Stamp tone={statusTone(inv.status)}>{inv.status}</Stamp></td>
                  <td className="mono" style={{fontSize:12}}>{fmtDate(inv.createdAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

function CustomersReport({ state, range }) {
  const rows = state.customers.map(c => {
    const quotes = state.quotations.filter(q => q.customer===c.name && q.feeType!=="Government Fee" && q.status==="Approved" && inRange(q.createdAt, range));
    const invoices = state.invoices.filter(inv => inv.customer===c.name && inv.feeType!=="Government Fee" && inRange(inv.createdAt, range));
    const invoiced = invoices.reduce((a,inv)=>a+inv.amount,0);
    const paid = invoices.reduce((a,inv)=>a+inv.payments.reduce((x,p)=>x+p.amount,0),0);
    const profFeeInvoiced = invoices.reduce((a,inv)=>a+inv.professionalFeeAmount,0);
    const paidTowardProfFee = invoices.reduce((a,inv)=>a+paidTowardProfessionalFee(inv),0);
    const jobCards = state.jobCards.filter(j => j.customer===c.name && (j.statusLog?.[0]?.at) && inRange(j.statusLog[0].at, range));
    return { customer: c.name, quotedValue: quotes.reduce((a,q)=>a+quoteBusinessVolume(q, state.serviceCosts),0), invoiced, paid, balance: Math.max(0, profFeeInvoiced-paidTowardProfFee), jobCards: jobCards.length };
  }).filter(r => r.quotedValue > 0 || r.invoiced > 0 || r.jobCards > 0)
    .sort((a,b) => b.invoiced - a.invoiced);

  return (
    <ReportTableCard title="Business volume by customer" empty={rows.length===0 ? "No customer activity in this period." : null} emptyIcon={UserCheck}
      onExport={rows.length ? ()=>exportCSV("customers.csv", ["Customer","Approved Quoted (QAR)","Invoiced (QAR)","Paid (QAR)","Balance (QAR)","Job Cards"],
        rows.map(r=>[r.customer, r.quotedValue, r.invoiced, r.paid, r.balance, r.jobCards])) : null}
      onExportExcel={rows.length ? ()=>exportExcel("customers.xlsx", ["Customer","Approved Quoted (QAR)","Invoiced (QAR)","Paid (QAR)","Balance (QAR)","Job Cards"],
        rows.map(r=>[r.customer, r.quotedValue, r.invoiced, r.paid, r.balance, r.jobCards])) : null}>
      <table className="agw-table">
        <thead><tr><th>Customer</th><th>Approved quoted</th><th>Invoiced</th><th>Paid</th><th>Balance</th><th>Job cards</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.customer}>
              <td>{r.customer}</td>
              <td className="mono">{money(r.quotedValue)}</td>
              <td className="mono">{money(r.invoiced)}</td>
              <td className="mono">{money(r.paid)}</td>
              <td className="mono" style={{ color: r.balance>0 ? "var(--danger)" : "var(--success)" }}>{money(r.balance)}</td>
              <td>{r.jobCards}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ReportTableCard>
  );
}

// Every Company customer, not just ones already flagged — CR opened date is a brand-new field
// with nothing backfilled yet, so filtering down to "requires audit" first would show nobody
// until someone had already gone customer-by-customer to fill it in. This is that fill-in tool:
// the CR opened date is editable right in the row, and the required/status columns update live
// the moment it's set — no need to open each customer's own detail view first.
function AuditingReport({ state, dispatch }) {
  const year = auditYearFor();
  // Defaults to the real client base, not every lead that ever auto-created a customer stub —
  // most of those never became paying customers and just add noise here. Still switchable to
  // "Others" or "All" for anyone who does need the full picture.
  const [categoryFilter, setCategoryFilter] = useState("Address Gateway Customers");
  const [saveError, setSaveError] = useState("");
  // Same reasoning as the identical helper in CustomerDetailModal's Auditing card — these were
  // fire-and-forget, so a failed save (e.g. a pending DB migration) silently reverted the field.
  const trySave = async (action) => {
    setSaveError("");
    try { await dispatch(action); }
    catch (err) { setSaveError(err instanceof ApiError ? err.message : "Couldn't save — please try again."); }
  };
  const rows = state.customers.filter(c => c.type === "Company" && (!categoryFilter || c.category === categoryFilter))
    .map(c => ({ c, required: auditRequired(c, year), status: auditStatusFor(c, year) }))
    .sort((a,b) => {
      const rank = (r) => !r.c.crOpenedAt ? 0 : (r.required && r.status==="Pending") ? 1 : 2;
      return rank(a) - rank(b) || a.c.name.localeCompare(b.c.name);
    });
  const requiredCount = rows.filter(r => r.required).length;
  const pendingCount = rows.filter(r => r.required && r.status === "Pending").length;
  const missingCrDate = rows.filter(r => !r.c.crOpenedAt).length;

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:12 }}>
        <select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} style={{ maxWidth:240 }}>
          <option value="">All customers</option>
          {CUSTOMER_CATEGORIES.map(cat=><option key={cat} value={cat}>{cat}</option>)}
        </select>
      </div>
      <ReportKpis items={[
        { label:"Total companies", value: rows.length },
        { label:"CR opened date missing", value: missingCrDate },
        { label:`Requiring a ${year} audit`, value: requiredCount },
        { label:"Still pending", value: pendingCount },
      ]} />
      <div className="side-note" style={{ marginBottom:16 }}>
        <AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>A company whose CR opened before 1 July {year} must submit an audit for {year} (window: {auditWindowLabel(year)}). Fill in each company's CR opened date below if it isn't set yet.
      </div>
      {saveError && <div className="side-note" style={{ color:"var(--danger)", marginTop:-6, marginBottom:16 }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{saveError}</div>}
      <ReportTableCard title={`All companies — auditing (${year})`} empty={rows.length===0 ? "No company customers yet." : null} emptyIcon={UserCheck}
        onExport={rows.length ? ()=>exportCSV(`auditing-${year}.csv`, ["Customer ID","Company","CR Opened","Audit Required","Audit Status","Contact","Phone","Email"],
          rows.map(r=>[r.c.id, r.c.name, r.c.crOpenedAt, r.required ? "Yes" : "No", r.required ? r.status : "—", r.c.contact||"", r.c.phone||"", r.c.email||""])) : null}>
        <table className="agw-table">
          <thead><tr><th>Company</th><th>CR opened</th><th>Required</th><th>Status</th><th>Contact</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.c.id}>
                <td>{r.c.name}<div className="mono" style={{fontSize:11,color:"var(--ink-soft)"}}>{r.c.id}</div></td>
                <td>
                  <input type="date" value={r.c.crOpenedAt || ""} style={{ fontSize:12, padding:"4px 6px" }}
                    onChange={e=>trySave({type:"UPDATE_CUSTOMER", id:r.c.id, payload:{crOpenedAt:e.target.value}})} />
                </td>
                <td>{!r.c.crOpenedAt ? <Stamp tone="neutral">Unknown</Stamp> : r.required ? <Stamp tone="warning">Yes</Stamp> : <Stamp tone="success">No</Stamp>}</td>
                <td>
                  {r.required ? (
                    <select value={r.status} style={{ fontSize:12, padding:"4px 6px" }}
                      onChange={e=>trySave({type:"SET_CUSTOMER_AUDIT_STATUS", id:r.c.id, year, payload:{status:e.target.value}})}>
                      <option>Pending</option><option>Submitted</option><option>Not Required</option>
                    </select>
                  ) : "—"}
                </td>
                <td style={{fontSize:12.5}}>{[r.c.contact, r.c.phone, r.c.email].filter(Boolean).join(" · ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

function UsersReport({ state, range }) {
  const total = state.employees.length;
  const active = state.employees.filter(e => e.active !== false).length;
  const deactivated = total - active;
  const roleCounts = {};
  state.employees.forEach(e => e.roles.forEach(r => { roleCounts[r] = (roleCounts[r]||0) + 1; }));
  const distinctRoles = Object.keys(roleCounts).length;

  const rows = state.employees.filter(e => e.active !== false).map(e => {
    const attendanceInPeriod = (e.attendance||[]).filter(a => inRange(a.date, range));
    const present = attendanceInPeriod.filter(a=>a.status==="Present").length;
    const absent = attendanceInPeriod.filter(a=>a.status==="Absent").length;
    const onLeaveDays = attendanceInPeriod.filter(a=>a.status==="Sick Leave"||a.status==="Annual Leave").length;
    const leaveRequests = state.leaveRequests.filter(r => r.employeeId===e.id && inRange(r.requestedAt, range));
    const approvedLeave = leaveRequests.filter(r=>r.status==="Approved").length;
    return {
      e, present, absent, onLeaveDays,
      leaveRequests: leaveRequests.length, approvedLeave,
      incentive: (state.incentiveLines || []).filter(l => l.salesperson_id === e.id && l.status === "paid" && inRange(l.paid_at, range)).reduce((a, l) => a + Number(l.final_amount), 0),
    };
  }).sort((a,b) => a.e.name.localeCompare(b.e.name));

  return (
    <div>
      <ReportKpis items={[
        { label:"Total users", value: total },
        { label:"Active", value: active },
        { label:"Deactivated", value: deactivated },
        { label:"Distinct roles in use", value: distinctRoles },
      ]} />

      <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:16 }}>
        {Object.entries(roleCounts).map(([r,ct]) => <span key={r} className="pill">{ROLE_LABEL[r]}: {ct}</span>)}
      </div>

      <ReportTableCard title="Team members" empty={rows.length===0 ? "No users yet." : null} emptyIcon={UserCog}
        onExport={rows.length ? ()=>exportCSV("user-base.csv", ["Name","Roles","Department","Status","Joined","Present days (period)","Absent days (period)","Leave/Vacation days (period)","Leave requests (period)","Incentive earned (QAR)"],
          rows.map(r=>[r.e.name, r.e.roles.map(x=>ROLE_LABEL[x]).join(" + "), r.e.dept, r.e.active===false?"Deactivated":"Active", fmtDate(r.e.joined), r.present, r.absent, r.onLeaveDays, r.leaveRequests, r.incentive])) : null}
        onExportExcel={rows.length ? ()=>exportExcel("user-base.xlsx", ["Name","Roles","Department","Status","Joined","Present days (period)","Absent days (period)","Leave/Vacation days (period)","Leave requests (period)","Incentive earned (QAR)"],
          rows.map(r=>[r.e.name, r.e.roles.map(x=>ROLE_LABEL[x]).join(" + "), r.e.dept, r.e.active===false?"Deactivated":"Active", fmtDate(r.e.joined), r.present, r.absent, r.onLeaveDays, r.leaveRequests, r.incentive])) : null}>
        <table className="agw-table">
          <thead><tr><th>User</th><th>Roles</th><th>Department</th><th>Status</th><th>Joined</th><th>Present</th><th>Absent</th><th>Leave/Vacation</th><th>Leave requests</th><th>Incentive</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.e.id}>
                <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{r.e.initials}</span>{r.e.name}</span></td>
                <td><span style={{display:"flex",gap:4,flexWrap:"wrap"}}>{r.e.roles.map(x=><span key={x} className="pill">{ROLE_LABEL[x]}</span>)}</span></td>
                <td>{r.e.dept}</td>
                <td>{r.e.active===false ? <Stamp tone="neutral">Deactivated</Stamp> : <Stamp tone="success">Active</Stamp>}</td>
                <td className="mono" style={{fontSize:12}}>{fmtDate(r.e.joined)}</td>
                <td>{r.present}</td>
                <td>{r.absent}</td>
                <td>{r.onLeaveDays}</td>
                <td>{r.leaveRequests}{r.approvedLeave>0 && <span style={{color:"var(--ink-soft)",fontSize:11}}> ({r.approvedLeave} approved)</span>}</td>
                <td className="mono" style={{color:"var(--gold)"}}>{money(r.incentive)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

function AttendanceHRReport({ state, range }) {
  const rows = state.employees.filter(e => e.active !== false).map(e => {
    const inPeriod = (e.attendance||[]).filter(a => inRange(a.date, range));
    const present = inPeriod.filter(a=>a.status==="Present").length;
    const absent = inPeriod.filter(a=>a.status==="Absent").length;
    const leaveVacation = inPeriod.filter(a=>a.status==="Sick Leave"||a.status==="Annual Leave").length;
    const marked = inPeriod.length;
    const rate = marked > 0 ? Math.round((present/marked)*100) : null;
    const flaggedDocs = (e.docs||[]).filter(d => docState(d.expiry).label !== "Valid").length;
    const pendingLeave = state.leaveRequests.filter(r=>r.employeeId===e.id && r.status==="Pending").length;
    return { e, present, absent, leaveVacation, rate, flaggedDocs, pendingLeave, leaveBalance: e.leaveBalance ?? 21 };
  });

  const avgRate = rows.filter(r=>r.rate!==null).length > 0
    ? Math.round(rows.filter(r=>r.rate!==null).reduce((a,r)=>a+r.rate,0) / rows.filter(r=>r.rate!==null).length) : 0;
  const totalPendingLeave = rows.reduce((a,r)=>a+r.pendingLeave,0);
  const totalFlaggedDocs = rows.reduce((a,r)=>a+r.flaggedDocs,0);
  const lowAttendance = rows.filter(r=>r.rate!==null && r.rate<70).length;

  return (
    <div>
      <ReportKpis items={[
        { label:"Avg attendance rate", value: `${avgRate}%` },
        { label:"Below 70% attendance", value: lowAttendance },
        { label:"Pending leave requests", value: totalPendingLeave },
        { label:"Staff documents flagged", value: totalFlaggedDocs },
      ]} />

      <ReportTableCard title="Attendance & HR standing by team member"
        onExport={()=>exportCSV("attendance-hr.csv", ["Name","Department","Attendance rate","Present","Absent","Leave/Vacation","Leave balance","Pending leave requests","Documents flagged"],
          rows.map(r=>[r.e.name, r.e.dept, r.rate!==null?`${r.rate}%`:"—", r.present, r.absent, r.leaveVacation, r.leaveBalance, r.pendingLeave, r.flaggedDocs]))}
        onExportExcel={()=>exportExcel("attendance-hr.xlsx", ["Name","Department","Attendance rate","Present","Absent","Leave/Vacation","Leave balance","Pending leave requests","Documents flagged"],
          rows.map(r=>[r.e.name, r.e.dept, r.rate!==null?`${r.rate}%`:"—", r.present, r.absent, r.leaveVacation, r.leaveBalance, r.pendingLeave, r.flaggedDocs]))}>
        <table className="agw-table">
          <thead><tr><th>User</th><th>Department</th><th>Attendance rate</th><th>Present</th><th>Absent</th><th>Leave/Vacation</th><th>Leave balance</th><th>Pending requests</th><th>Docs flagged</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.e.id}>
                <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{r.e.initials}</span>{r.e.name}</span></td>
                <td>{r.e.dept}</td>
                <td>{r.rate!==null ? <Stamp tone={r.rate>=90?"success":r.rate>=70?"warning":"danger"}>{r.rate}%</Stamp> : <span className="pill">No data</span>}</td>
                <td>{r.present}</td>
                <td>{r.absent}</td>
                <td>{r.leaveVacation}</td>
                <td>{r.leaveBalance} days</td>
                <td>{r.pendingLeave > 0 ? <Stamp tone="warning">{r.pendingLeave}</Stamp> : "—"}</td>
                <td>{r.flaggedDocs > 0 ? <Stamp tone="warning">{r.flaggedDocs}</Stamp> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

function IncentivesReport({ state, range }) {
  // Pending Approval + Verified + Paid, scoped to this period by when the line was created
  // (i.e. when the triggering payment was recorded) — rejected/revoked lines contributed nothing
  // and are excluded.
  const lines = (state.incentiveLines || []).filter(l => inRange(l.created_at, range) && l.status !== "rejected" && l.status !== "revoked");
  const bySalesperson = {};
  lines.forEach(l => { bySalesperson[l.salesperson_id] = (bySalesperson[l.salesperson_id] || 0) + Number(l.final_amount); });
  const rows = state.employees.filter(e => e.active !== false).map(e => ({ e, incentive: bySalesperson[e.id] || 0 })).filter(r => r.incentive > 0);
  const total = rows.reduce((a,r)=>a+r.incentive,0);

  return (
    <div>
      <ReportKpis items={[
        { label:"Salespeople with incentives", value: rows.length },
        { label:"Total incentive value (period)", value: money(total) },
      ]} />
      <ReportTableCard title="Incentive earned by salesperson" empty={rows.length===0 ? "No incentives recorded in this period." : null} emptyIcon={Coins}
        onExport={rows.length ? ()=>exportCSV("incentives.csv", ["Employee","Roles","Department","Incentive (QAR)"],
          rows.map(r=>[r.e.name, r.e.roles.map(x=>ROLE_LABEL[x]).join(" + "), r.e.dept, r.incentive])) : null}
        onExportExcel={rows.length ? ()=>exportExcel("incentives.xlsx", ["Employee","Roles","Department","Incentive (QAR)"],
          rows.map(r=>[r.e.name, r.e.roles.map(x=>ROLE_LABEL[x]).join(" + "), r.e.dept, r.incentive])) : null}>
        <table className="agw-table">
          <thead><tr><th>Employee</th><th>Roles</th><th>Department</th><th>Incentive (period)</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.e.id}>
                <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{r.e.initials}</span>{r.e.name}</span></td>
                <td><span style={{display:"flex",gap:4,flexWrap:"wrap"}}>{r.e.roles.map(x=><span key={x} className="pill">{ROLE_LABEL[x]}</span>)}</span></td>
                <td>{r.e.dept}</td>
                <td className="mono" style={{color:"var(--gold)"}}>{money(r.incentive)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
      <div className="side-note" style={{marginTop:-8}}>Includes Pending Approval, Verified and Paid lines created in this period. See the Incentives page for the full per-line approval workflow.</div>
    </div>
  );
}

function OperationsReport({ state, range }) {
  const jobs = state.jobCards.filter(j => j.statusLog?.[0]?.at && inRange(j.statusLog[0].at, range));
  const byStatus = jobs.reduce((acc,j) => { acc[j.status] = (acc[j.status]||0)+1; return acc; }, {});
  const completed = jobs.filter(j=>j.status==="Completed").length;
  const cancelled = jobs.filter(j=>j.status==="Cancelled").length;
  const completionRate = jobs.length > 0 ? Math.round((completed/jobs.length)*100) : 0;

  return (
    <div>
      <ReportKpis items={[
        { label:"Job cards created", value: jobs.length },
        { label:"Completed", value: completed },
        { label:"Cancelled", value: cancelled },
        { label:"Completion rate", value: `${completionRate}%` },
      ]} />
      <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:16 }}>
        {Object.entries(byStatus).map(([st,ct]) => <Stamp key={st} tone={statusTone(st)}>{st}: {ct}</Stamp>)}
      </div>
      <ReportTableCard title="Job cards" empty={jobs.length===0 ? "No job cards created in this period." : null} emptyIcon={ClipboardList}
        onExport={jobs.length ? ()=>exportCSV("operations.csv", ["Job Card","Customer","Service","Priority","Status","Created"],
          jobs.map(j=>[j.id, j.customer, j.service, j.priority, j.status, fmtDate(j.statusLog[0].at)])) : null}
        onExportExcel={jobs.length ? ()=>exportExcel("operations.xlsx", ["Job Card","Customer","Service","Priority","Status","Created"],
          jobs.map(j=>[j.id, j.customer, j.service, j.priority, j.status, fmtDate(j.statusLog[0].at)])) : null}>
        <table className="agw-table">
          <thead><tr><th>Job card</th><th>Customer</th><th>Service</th><th>Priority</th><th>Status</th><th>Created</th></tr></thead>
          <tbody>
            {jobs.map(j => (
              <tr key={j.id}>
                <td className="mono">{j.id}</td><td>{j.customer}</td>
                <td style={{maxWidth:180}}>{j.service}</td><td>{j.priority}</td>
                <td><Stamp tone={statusTone(j.status)}>{j.status}</Stamp></td>
                <td className="mono" style={{fontSize:12}}>{fmtDate(j.statusLog[0].at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

function EmployeeTasksReport({ state, range }) {
  const tasks = state.tasks.filter(t => inRange(t.createdAt, range));
  const completed = tasks.filter(t => t.status === "Completed").length;
  const pending = tasks.filter(t => !["Completed","Rejected","Cancelled"].includes(t.status)).length;
  const completionRate = tasks.length > 0 ? Math.round((completed/tasks.length)*100) : 0;
  const nameOf = (uid) => state.employees.find(e=>e.id===uid)?.name || uid;

  const columns = [
    { key:"id", label:"Task" }, { key:"title", label:"Title" }, { key:"assignee", label:"Assigned To" },
    { key:"priority", label:"Priority" }, { key:"status", label:"Status" }, { key:"progress", label:"Progress %" }, { key:"dueDate", label:"Due Date" },
  ];
  const pdfRows = tasks.map(t => ({ id:t.id, title:t.title, assignee: nameOf(t.assignedTo), priority:t.priority, status:t.status, progress:t.progressPct, dueDate: fmtDate(t.dueDate) }));

  return (
    <div>
      <ReportKpis items={[
        { label:"Tasks created", value: tasks.length },
        { label:"Completed", value: completed },
        { label:"Open", value: pending },
        { label:"Completion rate", value: `${completionRate}%` },
      ]} />
      <ReportTableCard title="Employee tasks" empty={tasks.length===0 ? "No tasks created in this period." : null} emptyIcon={ListChecks}
        onExport={tasks.length ? ()=>exportCSV("employee-tasks.csv", ["Task","Title","Assigned To","Priority","Status","Progress %","Due Date"],
          tasks.map(t=>[t.id, t.title, nameOf(t.assignedTo), t.priority, t.status, t.progressPct, t.dueDate||""])) : null}
        onExportExcel={tasks.length ? ()=>exportExcel("employee-tasks.xlsx", columns.map(c=>c.label), pdfRows.map(r=>columns.map(c=>r[c.key]))) : null}
        onExportPdf={tasks.length ? ()=>exportPdf("Employee Tasks", `${fmtDate(range[0])} – ${fmtDate(range[1])}`, columns, pdfRows) : null}>
        <table className="agw-table">
          <thead><tr><th>Task</th><th>Title</th><th>Assigned to</th><th>Priority</th><th>Status</th><th>Progress</th><th>Due date</th></tr></thead>
          <tbody>
            {tasks.map(t => (
              <tr key={t.id}>
                <td className="mono">{t.id}</td><td style={{maxWidth:200}}>{t.title}</td><td>{nameOf(t.assignedTo)}</td>
                <td>{t.priority}</td><td><Stamp tone={statusTone(t.status)}>{t.status}</Stamp></td>
                <td className="mono">{t.progressPct}%</td>
                <td className="mono" style={{fontSize:12}}>{fmtDate(t.dueDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

// "Employee-wise Completion" and "Pending/Completed Tasks" are always today's live snapshot
// (matches the Dashboard widget); "Target Achievement" and "Revenue"/"Sales" respect the report's
// period picker; "Monthly Performance" is always the current calendar month regardless of the
// period picker — all computed client-side from state via the shared salesTasksHelpers, same as
// every other report tab here filters already-loaded state instead of calling a dedicated backend
// report endpoint.
function SalesDailyTasksReport({ state, range, salesFilter = [] }) {
  const defs = state.salesTaskDefs || [];
  if (defs.length === 0) return <Empty icon={ListChecks} text="Sales Daily Tasks aren't set up yet." />;

  const data = { logs: state.salesTaskLogs || [], quotations: state.quotations, salesOrders: state.salesOrders, invoices: state.invoices };
  const today = salesTaskToday();
  const from = range[0] || "2000-01-01";
  const to = range[1] || today;
  const monthStart = firstOfMonthStr();
  const allSalesUsers = state.employees.filter(e => e.active !== false && (e.roles.includes("sales_exec") || e.roles.includes("sales_manager")));
  const salesUsers = salesFilter.length ? allSalesUsers.filter(u => salesFilter.includes(u.id)) : allSalesUsers;

  const rows = salesUsers.map(owner => ({
    owner,
    today: userTaskSnapshot(defs, data, owner.id, today, today),
    period: userTaskSnapshot(defs, data, owner.id, from, to),
    month: userTaskSnapshot(defs, data, owner.id, monthStart, today),
  }));
  const avgCompletion = rows.length ? Math.round(rows.reduce((a,r)=>a+r.today.completionPct,0)/rows.length) : 0;
  const totalRevenue = rows.reduce((a,r)=>a+r.period.revenue,0);
  const totalSales = rows.reduce((a,r)=>a+r.period.sales,0);

  const columns = [
    { key:"employee", label:"Employee" }, { key:"completion", label:"Employee-wise Completion" }, { key:"target", label:"Target Achievement" },
    { key:"revenue", label:"Revenue" }, { key:"sales", label:"Sales" }, { key:"pending", label:"Pending Tasks" },
    { key:"completed", label:"Completed Tasks" }, { key:"monthly", label:"Monthly Performance" },
  ];
  const pdfRows = rows.map(r => ({
    employee: r.owner.name, completion: `${r.today.completionPct}%`, target: `${r.period.targetAchievementPct}%`,
    revenue: money(r.period.revenue), sales: money(r.period.sales), pending: r.today.pendingCount,
    completed: r.today.completedCount, monthly: `${r.month.completionPct}%`,
  }));

  return (
    <div>
      <ReportKpis items={[
        { label:"Salespeople tracked", value: rows.length },
        { label:"Avg. today's completion", value: `${avgCompletion}%` },
        { label:"Revenue (period)", value: money(totalRevenue) },
        { label:"Sales (period)", value: money(totalSales) },
      ]} />
      <ReportTableCard title="Sales Daily Tasks — employee performance" empty={rows.length===0 ? "No sales team members yet." : null} emptyIcon={ListChecks}
        onExport={rows.length ? ()=>exportCSV("sales-daily-tasks.csv", columns.map(c=>c.label), pdfRows.map(r=>columns.map(c=>r[c.key]))) : null}
        onExportExcel={rows.length ? ()=>exportExcel("sales-daily-tasks.xlsx", columns.map(c=>c.label), pdfRows.map(r=>columns.map(c=>r[c.key]))) : null}
        onExportPdf={rows.length ? ()=>exportPdf("Sales Daily Tasks", `${fmtDate(range[0])} – ${fmtDate(range[1])}`, columns, pdfRows) : null}>
        <table className="agw-table">
          <thead><tr><th>Employee</th><th>Completion</th><th>Target achievement</th><th>Revenue</th><th>Sales</th><th>Pending</th><th>Completed</th><th>Monthly</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.owner.id}>
                <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{r.owner.initials}</span>{r.owner.name}</span></td>
                <td className="mono" style={{ color: dailyCompletionColor(r.today.completionPct), fontWeight:600 }}>{r.today.completionPct}%</td>
                <td className="mono">{r.period.targetAchievementPct}%</td>
                <td className="mono">{money(r.period.revenue)}</td>
                <td className="mono">{money(r.period.sales)}</td>
                <td className="mono">{r.today.pendingCount}</td>
                <td className="mono">{r.today.completedCount}</td>
                <td className="mono">{r.month.completionPct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

function LeadPerformanceReport({ state, range, salesFilter = [] }) {
  const leads = state.leads.filter(l => l.assignedAt && inRange(l.assignedAt, range) && (salesFilter.length === 0 || salesFilter.includes(l.owner)));
  const slaOf = (l) => {
    const met = (l.followUps||[]).some(f => f.at && new Date(f.at) >= new Date(l.assignedAt));
    if (met) return "Met";
    if (l.slaViolated || (l.slaDueAt && new Date(l.slaDueAt) < new Date())) return "Violated";
    return "Pending";
  };
  const met = leads.filter(l => slaOf(l)==="Met").length;
  const violated = leads.filter(l => slaOf(l)==="Violated").length;
  const slaRate = leads.length > 0 ? Math.round((met/leads.length)*100) : 0;
  const nameOf = (uid) => state.employees.find(e=>e.id===uid)?.name || uid;

  const columns = [
    { key:"id", label:"Lead" }, { key:"company", label:"Company" }, { key:"owner", label:"Owner" },
    { key:"assignedAt", label:"Assigned At" }, { key:"slaDueAt", label:"SLA Due" }, { key:"sla", label:"SLA" },
  ];
  const pdfRows = leads.map(l => ({ id:l.id, company:l.company, owner: nameOf(l.owner), assignedAt: fmtDate(l.assignedAt), slaDueAt: fmtDate(l.slaDueAt), sla: slaOf(l) }));

  return (
    <div>
      <ReportKpis items={[
        { label:"Leads assigned", value: leads.length },
        { label:"SLA met", value: met },
        { label:"SLA violated", value: violated },
        { label:"SLA rate", value: `${slaRate}%` },
      ]} />
      <ReportTableCard title="Lead assignment SLA performance" empty={leads.length===0 ? "No leads assigned in this period." : null} emptyIcon={UserPlus}
        onExport={leads.length ? ()=>exportCSV("lead-performance.csv", ["Lead","Company","Owner","Assigned At","SLA Due","SLA"],
          leads.map(l=>[l.id, l.company, nameOf(l.owner), l.assignedAt||"", l.slaDueAt||"", slaOf(l)])) : null}
        onExportExcel={leads.length ? ()=>exportExcel("lead-performance.xlsx", columns.map(c=>c.label), pdfRows.map(r=>columns.map(c=>r[c.key]))) : null}
        onExportPdf={leads.length ? ()=>exportPdf("Lead Performance", `${fmtDate(range[0])} – ${fmtDate(range[1])}`, columns, pdfRows) : null}>
        <table className="agw-table">
          <thead><tr><th>Lead</th><th>Company</th><th>Owner</th><th>Assigned at</th><th>SLA due</th><th>SLA</th></tr></thead>
          <tbody>
            {leads.map(l => (
              <tr key={l.id}>
                <td className="mono">{l.id}</td><td>{l.company}</td><td>{nameOf(l.owner)}</td>
                <td className="mono" style={{fontSize:12}}>{fmtDate(l.assignedAt)}</td>
                <td className="mono" style={{fontSize:12}}>{fmtDate(l.slaDueAt)}</td>
                <td><Stamp tone={slaOf(l)==="Met" ? "success" : slaOf(l)==="Violated" ? "danger" : "warning"}>{slaOf(l)}</Stamp></td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

function AttendanceHoursReport({ state, range, userId }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let cancelled = false;
    // This report fetches its own data server-side (attendance can span a long history), so the
    // "own only" scoping ReportsPage applies to every other tab's client-side state has to be
    // passed through as an explicit userId here instead — undefined for full-access roles fetches
    // everyone, same as before.
    api.hr.attendanceSummary(range[0], range[1], userId).then(data => { if (!cancelled) setRows(Array.isArray(data) ? data : [data]); }).catch(() => { if (!cancelled) setRows([]); });
    return () => { cancelled = true; };
  }, [range[0], range[1], userId]);

  const nameOf = (uid) => state.employees.find(e=>e.id===uid)?.name || uid;
  const deptOf = (uid) => state.employees.find(e=>e.id===uid)?.dept || "";
  const loaded = rows !== null;
  const list = rows || [];
  const totalHours = list.reduce((a,r)=>a+r.totalHours,0);
  const totalLate = list.reduce((a,r)=>a+r.lateCount,0);

  const columns = [
    { key:"employee", label:"Employee" }, { key:"department", label:"Department" }, { key:"presentDays", label:"Present Days" },
    { key:"totalHours", label:"Total Hours" }, { key:"lateCount", label:"Late Arrivals" }, { key:"earlyCount", label:"Early Departures" },
  ];
  const pdfRows = list.map(r => ({ employee: nameOf(r.userId), department: deptOf(r.userId), presentDays: r.presentDays, totalHours: r.totalHours, lateCount: r.lateCount, earlyCount: r.earlyCount }));

  return (
    <div>
      <ReportKpis items={[
        { label:"Employees", value: list.length },
        { label:"Total hours logged", value: totalHours.toFixed(1) },
        { label:"Late arrivals", value: totalLate },
      ]} />
      <ReportTableCard title="Attendance — hours & lateness" empty={!loaded ? "Loading…" : list.length===0 ? "No attendance records in this period." : null} emptyIcon={Clock}
        onExport={list.length ? ()=>exportCSV("attendance-hours.csv", ["Employee","Department","Present Days","Total Hours","Late Arrivals","Early Departures"],
          list.map(r=>[nameOf(r.userId), deptOf(r.userId), r.presentDays, r.totalHours, r.lateCount, r.earlyCount])) : null}
        onExportExcel={list.length ? ()=>exportExcel("attendance-hours.xlsx", columns.map(c=>c.label), pdfRows.map(r=>columns.map(c=>r[c.key]))) : null}
        onExportPdf={list.length ? ()=>exportPdf("Attendance", `${fmtDate(range[0])} – ${fmtDate(range[1])}`, columns, pdfRows) : null}>
        <table className="agw-table">
          <thead><tr><th>Employee</th><th>Department</th><th>Present days</th><th>Total hours</th><th>Late arrivals</th><th>Early departures</th></tr></thead>
          <tbody>
            {list.map(r => (
              <tr key={r.userId}>
                <td>{nameOf(r.userId)}</td><td>{deptOf(r.userId)}</td>
                <td>{r.presentDays}</td><td className="mono">{r.totalHours}h</td>
                <td>{r.lateCount > 0 ? <Stamp tone="warning">{r.lateCount}</Stamp> : "—"}</td>
                <td>{r.earlyCount > 0 ? <Stamp tone="warning">{r.earlyCount}</Stamp> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* DATA MANAGER                                                            */
/* ---------------------------------------------------------------------- */

const ARCHIVE_REASONS = ["Email Bounced","No WhatsApp Number","Invalid Email","Wrong Mobile Number","Wrong Information"];
const normPhone = (p) => (p||"").replace(/[^\d]/g,"");
const normEmail = (e) => (e||"").trim().toLowerCase();
const normCompany = (c) => (c||"").trim().toLowerCase();

function findDuplicateDataRecord(records, { mobile, email, companyName }, excludeId=null) {
  const m = normPhone(mobile), e = normEmail(email), c = normCompany(companyName);
  return records.find(d => d.id !== excludeId && (
    (m && normPhone(d.mobile) === m) ||
    (e && normEmail(d.email) === e) ||
    (c && normCompany(d.companyName) === c)
  ));
}
// state.dataUserActivity only ever holds today's rows (GET /data-manager/activity filters server-
// side by activity_date) — a user with no row yet today just hasn't sent/called anything, not an
// error, so the zero default below is the normal case for most of the team most mornings.
function todayDataActivity(emp, state) {
  const row = (state?.dataUserActivity || []).find(a => a.userId === emp.id);
  return row || { emailsSent: 0, whatsappsSent: 0, callsCompleted: 0, lastEmailAt: null, lastWhatsappAt: null, lastCallAt: null };
}
const minutesSince = (iso) => iso ? (Date.now() - new Date(iso).getTime()) / 60000 : Infinity;

function DataManagerPage({ state, dispatch, role, userId, glassTheme }) {
  const [, forceTick] = useState(0);
  useEffect(() => { const t = setInterval(() => forceTick(x => x+1), 15000); return () => clearInterval(t); }, []);
  const canManage = role === "data_manager" || ADMIN_LIKE.includes(role);
  const [tab, setTab] = useState(canManage ? "pool" : "my");

  const tabs = canManage
    ? [{key:"pool",label:"Company Data Pool"},{key:"my",label:"My Data"},{key:"byUser",label:"By User"},{key:"datasets",label:"Data Sets"},{key:"add",label:"Add Data"},{key:"campaigns",label:"Bulk Email"},{key:"archived",label:"Archived Data"},{key:"templates",label:"Templates"},{key:"settings",label:"Settings"},{key:"reports",label:"Reports"}]
    : [{key:"my",label:"My Data"},{key:"add",label:"Add Data"}];

  return (
    <div className={glassTheme ? "theme-glass-page" : undefined}>
      <div className="tabbar" style={{ marginBottom: 16 }}>
        {tabs.map(t => <button key={t.key} className={`tab ${tab===t.key?"active":""}`} onClick={()=>setTab(t.key)}>{t.label}</button>)}
      </div>
      {tab === "my" && <MyDataTab state={state} dispatch={dispatch} role={role} userId={userId} />}
      {tab === "pool" && canManage && <DataPoolTab state={state} dispatch={dispatch} role={role} userId={userId} />}
      {tab === "byUser" && canManage && <DataByUserTab state={state} />}
      {tab === "datasets" && canManage && <DataSetsTab state={state} dispatch={dispatch} />}
      {tab === "add" && <AddDataTab state={state} dispatch={dispatch} role={role} userId={userId} />}
      {tab === "campaigns" && canManage && <EmailCampaignsTab />}
      {tab === "archived" && canManage && <ArchivedDataTab state={state} dispatch={dispatch} />}
      {tab === "templates" && canManage && <DataTemplatesTab state={state} dispatch={dispatch} />}
      {tab === "settings" && canManage && <DataSettingsTab state={state} dispatch={dispatch} />}
      {tab === "reports" && canManage && <DataReportsTab state={state} dispatch={dispatch} />}
    </div>
  );
}

function MyDataTab({ state, dispatch, role, userId }) {
  // No glassTheme prop here — this is a sub-component nested inside DataManagerPage's own
  // root, which already carries the "theme-glass-page" class when it's on, so the glass CSS
  // cascades down to this tab's .agw-card/.agw-grid content without needing its own className.
  const me = state.employees.find(e => e.id === userId);
  const settings = state.dataSettings;
  const act = todayDataActivity(me, state);
  const myRecords = state.dataRecords.filter(d =>
    d.status !== "Archived" && d.status !== "Converted to Lead" &&
    ((d.dataCategory === "Own" && d.dataOwner === userId) || (d.dataCategory === "Company" && d.assignedUser === userId))
  );
  const ownCount = myRecords.filter(d=>d.dataCategory==="Own").length;
  const companyCount = myRecords.filter(d=>d.dataCategory==="Company").length;
  const pendingFollowups = myRecords.filter(d => !d.emailSentAt && !d.whatsappSentAt).length;
  const pg = usePagination(myRecords);

  const [convertFor, setConvertFor] = useState(null);
  const [archiveFor, setArchiveFor] = useState(null);
  const [emailFor, setEmailFor] = useState(null);
  const [whatsappFor, setWhatsappFor] = useState(null);

  // A record that was already emailed/WhatsApp'd stays off-limits for a full month regardless of
  // who's sending or the team's daily pacing — re-contacting too soon reads as spam to the
  // recipient. Separate from (and checked before) the per-user daily-cap/interval limits below.
  const RECONTACT_COOLDOWN_DAYS = 30;
  const recontactBlockedReason = (sentAt) => {
    if (!sentAt) return null;
    const days = daysSince(sentAt);
    if (days >= RECONTACT_COOLDOWN_DAYS) return null;
    return `Contacted ${days}d ago — again in ${RECONTACT_COOLDOWN_DAYS - days}d`;
  };
  const emailBlockedReason = (d) => {
    if (!d.email) return "No email";
    const recontact = recontactBlockedReason(d.emailSentAt);
    if (recontact) return recontact;
    if (act.emailsSent >= settings.dailyEmailTarget) return "Daily limit reached";
    const mins = minutesSince(act.lastEmailAt);
    if (mins < settings.emailIntervalMinutes) return `Wait ${Math.ceil(settings.emailIntervalMinutes - mins)}m`;
    return null;
  };
  const whatsappBlockedReason = (d) => {
    if (!d.mobile) return "No mobile";
    const recontact = recontactBlockedReason(d.whatsappSentAt);
    if (recontact) return recontact;
    if (act.whatsappsSent >= settings.dailyWhatsappTarget) return "Daily limit reached";
    const mins = minutesSince(act.lastWhatsappAt);
    if (mins < settings.whatsappIntervalMinutes) return `Wait ${Math.ceil(settings.whatsappIntervalMinutes - mins)}m`;
    return null;
  };
  const callBlockedReason = (d) => {
    if (!d.mobile) return "No mobile";
    const recontact = recontactBlockedReason(d.callCompletedAt);
    if (recontact) return recontact;
    if (act.callsCompleted >= settings.dailyCallTarget) return "Daily limit reached";
    return null;
  };

  const confirmSendEmail = (d, subject, body) => {
    const a = document.createElement("a");
    a.href = `mailto:${d.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    dispatch({ type:"SEND_DATA_EMAIL", id:d.id, userId });
  };
  const confirmSendWhatsapp = (d, text) => {
    const a = document.createElement("a");
    a.href = `https://wa.me/${normPhone(d.mobile)}?text=${encodeURIComponent(text)}`;
    a.target = "_blank"; a.rel = "noopener noreferrer";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    dispatch({ type:"SEND_DATA_WHATSAPP", id:d.id, userId });
  };
  const markCallCompleted = (d) => dispatch({ type:"COMPLETE_DATA_CALL", id:d.id, userId });

  return (
    <div>
      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(6,1fr)", marginBottom: 12 }}>
        <div className="agw-card"><div className="kpi-label">Today's available data</div><div className="kpi-value disp">{myRecords.length}</div></div>
        <div className="agw-card"><div className="kpi-label">Own data</div><div className="kpi-value disp">{ownCount}</div></div>
        <div className="agw-card"><div className="kpi-label">Company assigned</div><div className="kpi-value disp">{companyCount}</div></div>
        <div className="agw-card"><div className="kpi-label">Email progress</div><div className="kpi-value disp">{act.emailsSent}/{settings.dailyEmailTarget}</div></div>
        <div className="agw-card"><div className="kpi-label">WhatsApp progress</div><div className="kpi-value disp">{act.whatsappsSent}/{settings.dailyWhatsappTarget}</div></div>
        <div className="agw-card"><div className="kpi-label">Call progress</div><div className="kpi-value disp">{act.callsCompleted}/{settings.dailyCallTarget}</div></div>
      </div>
      <div className="side-note" style={{ marginBottom: 16 }}>{pendingFollowups} record{pendingFollowups!==1?"s":""} pending first contact.</div>

      {myRecords.length === 0 ? <div className="agw-card"><Empty icon={Database} text="No data assigned yet — check Add Data or wait for the daily auto-assignment." /></div> : (
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {pg.pageRows.map((d, i) => {
          const eDis = emailBlockedReason(d), wDis = whatsappBlockedReason(d), cDis = callBlockedReason(d);
          return (
            <div key={d.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
              <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
              <div style={{ flex:"1 1 220px", minWidth:0 }}>
                <div style={{ fontSize:13.5, fontWeight:500 }}>{d.companyName} <span className="mono" style={{fontSize:11,color:"var(--ink-soft)",fontWeight:400}}>{d.id}</span></div>
                <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{[d.contactName, d.mobile, d.email].filter(Boolean).join(" · ")}</div>
              </div>
              <span className="pill">{d.dataCategory}</span>
              <Stamp tone={statusTone(d.status)}>{d.status}</Stamp>
              {d.emailSentAt ? <Stamp tone="success">Emailed</Stamp> : <button className="btn btn-sm" disabled={!!eDis} title={eDis||"Send email"} onClick={()=>setEmailFor(d)}><Mail size={12}/> Email</button>}
              {d.whatsappSentAt ? <Stamp tone="success">WhatsApp sent</Stamp> : <button className="btn btn-sm" disabled={!!wDis} title={wDis||"Send WhatsApp"} onClick={()=>setWhatsappFor(d)}><MessageCircle size={12}/> WhatsApp</button>}
              {d.callCompletedAt ? <Stamp tone="success">Called</Stamp> : <button className="btn btn-sm" disabled={!!cDis} title={cDis||"Mark call completed"} onClick={()=>markCallCompleted(d)}><Phone size={12}/> Call</button>}
              <span style={{ display:"flex", gap:6, marginLeft:"auto" }}>
                <button className="btn btn-sm btn-ghost" onClick={()=>setConvertFor(d)}>Convert</button>
                <button className="btn btn-sm btn-ghost" style={{color:"var(--danger)"}} onClick={()=>setArchiveFor(d)}>Invalid</button>
              </span>
            </div>
          );
        })}
      </div>)}
      <PaginationBar {...pg} />

      {convertFor && <ConfirmModal title={`Convert ${convertFor.id} to a lead?`} body={`${convertFor.companyName} — this creates a new CRM lead linked back to this data record.`} confirmLabel="Convert"
        onConfirm={()=>dispatch({type:"CONVERT_DATA_TO_LEAD", id:convertFor.id, by:userId})} onClose={()=>setConvertFor(null)} />}
      {archiveFor && <ArchiveDataModal record={archiveFor} dispatch={dispatch} onClose={()=>setArchiveFor(null)} />}
      {emailFor && <SendDataEmailModal record={emailFor} settings={settings} onConfirm={confirmSendEmail} onClose={()=>setEmailFor(null)} />}
      {whatsappFor && <SendDataWhatsappModal record={whatsappFor} settings={settings} onConfirm={confirmSendWhatsapp} onClose={()=>setWhatsappFor(null)} />}
    </div>
  );
}

function SendDataEmailModal({ record, settings, onConfirm, onClose }) {
  const [subject, setSubject] = useState(settings.emailTemplate.subject);
  const [body, setBody] = useState(settings.emailTemplate.body);
  return (
    <Modal title="Send email" sub="Review the content before sending." onClose={onClose} width={520}>
      <div className="field"><label>To</label><input value={`${record.contactName ? record.contactName+" — " : ""}${record.email}`} disabled style={{ background:"var(--page)" }} /></div>
      <div className="field"><label>Subject</label><input value={subject} onChange={e=>setSubject(e.target.value)} /></div>
      <div className="field"><label>Message</label><textarea rows={7} value={body} onChange={e=>setBody(e.target.value)} /></div>
      <div className="side-note" style={{ marginTop:0 }}>Confirming opens your email app with this message ready to send, and logs it against {record.id}.</div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={()=>{ onConfirm(record, subject, body); onClose(); }}><Mail size={14}/> Confirm & send</button>
      </div>
    </Modal>
  );
}

function SendDataWhatsappModal({ record, settings, onConfirm, onClose }) {
  const [text, setText] = useState(settings.whatsappTemplate.body);
  return (
    <Modal title="Send WhatsApp" sub="Review the message before sending." onClose={onClose} width={480}>
      <div className="field"><label>To</label><input value={`${record.contactName ? record.contactName+" — " : ""}${record.mobile}`} disabled style={{ background:"var(--page)" }} /></div>
      <div className="field"><label>Message</label><textarea rows={7} value={text} onChange={e=>setText(e.target.value)} /></div>
      <div className="side-note" style={{ marginTop:0 }}>Confirming opens WhatsApp with this message ready to send, and logs it against {record.id}.</div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={()=>{ onConfirm(record, text); onClose(); }}><MessageCircle size={14}/> Confirm & send</button>
      </div>
    </Modal>
  );
}

function ArchiveDataModal({ record, dispatch, onClose }) {
  const [reason, setReason] = useState(ARCHIVE_REASONS[0]);
  return (
    <Modal title={`Mark ${record.id} as invalid`} sub={record.companyName} onClose={onClose}>
      <div className="field"><label>Reason</label>
        <select value={reason} onChange={e=>setReason(e.target.value)}>
          {ARCHIVE_REASONS.map(r=><option key={r}>{r}</option>)}
        </select>
      </div>
      <div className="side-note" style={{ marginTop:0 }}>This moves the record to Archived Data permanently — it can't be assigned again or enter the daily pool.</div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" style={{background:"var(--danger)",borderColor:"var(--danger)"}} onClick={()=>{ dispatch({type:"MARK_DATA_INVALID", id:record.id, reason}); onClose(); }}>Archive</button>
      </div>
    </Modal>
  );
}

function DataPoolTab({ state, dispatch, role, userId }) {
  const pool = state.dataRecords.filter(d => d.dataCategory === "Company" && d.status !== "Archived" && d.status !== "Converted to Lead");
  const unassigned = pool.filter(d => !d.assignedUser);
  const assigned = pool.filter(d => d.assignedUser);
  const ownTotal = state.dataRecords.filter(d => d.dataCategory==="Own" && d.status!=="Archived" && d.status!=="Converted to Lead").length;
  const [assignFor, setAssignFor] = useState(null);
  const salesUsers = state.employees.filter(e => e.active !== false && e.roles.some(r => ["sales_exec","sales_manager"].includes(r)));
  const pg = usePagination(pool);

  return (
    <div>
      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(4,1fr)", marginBottom: 18 }}>
        <div className="agw-card"><div className="kpi-label">Company Data Pool (unassigned)</div><div className="kpi-value disp">{unassigned.length}</div></div>
        <div className="agw-card"><div className="kpi-label">Assigned company data</div><div className="kpi-value disp">{assigned.length}</div></div>
        <div className="agw-card"><div className="kpi-label">Own data (all users)</div><div className="kpi-value disp">{ownTotal}</div></div>
        <div className="agw-card"><div className="kpi-label">Sales users</div><div className="kpi-value disp">{salesUsers.length}</div></div>
      </div>

      {pool.length === 0 ? <div className="agw-card"><Empty icon={Database} text="Company Data Pool is empty — import data to get started." /></div> : (
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {pg.pageRows.map((d, i) => (
          <div key={d.id} className="agw-card" style={{ padding:"12px 16px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
            <span className="mono" style={{ fontSize:12, color:"var(--ink-soft)", width:18, flexShrink:0 }}>{pg.start + i + 1}</span>
            <div style={{ flex:"1 1 220px", minWidth:0 }}>
              <div style={{ fontSize:13.5, fontWeight:500 }}>{d.companyName} <span className="mono" style={{fontSize:11,color:"var(--ink-soft)",fontWeight:400}}>{d.id}</span></div>
              <div style={{ fontSize:11.5, color:"var(--ink-soft)" }}>{[d.contactName, d.mobile, d.email].filter(Boolean).join(" · ")}</div>
            </div>
            <span className="pill">{d.businessCategory || "—"}</span>
            {d.assignedUser ? <span style={{fontSize:12.5}}>{state.employees.find(e=>e.id===d.assignedUser)?.name}</span> : <span className="pill">Unassigned</span>}
            <Stamp tone={statusTone(d.status)}>{d.status}</Stamp>
            <span style={{ marginLeft:"auto" }}><button className="btn btn-sm" onClick={()=>setAssignFor(d)}>{d.assignedUser ? "Reassign" : "Assign"}</button></span>
          </div>
        ))}
      </div>)}
      <PaginationBar {...pg} />

      {assignFor && <AssignDataModal record={assignFor} salesUsers={salesUsers} dispatch={dispatch} onClose={()=>setAssignFor(null)} />}
    </div>
  );
}

function AssignDataModal({ record, salesUsers, dispatch, onClose }) {
  const [uid, setUid] = useState(record.assignedUser || "");
  return (
    <Modal title={`${record.assignedUser ? "Reassign" : "Assign"} ${record.id}`} sub={record.companyName} onClose={onClose}>
      <div className="field"><label>Assign to</label>
        <select value={uid} onChange={e=>setUid(e.target.value)}>
          <option value="">— Unassigned —</option>
          {salesUsers.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={()=>{ dispatch({type:"ASSIGN_DATA_RECORD", id:record.id, userId: uid || null}); onClose(); }}>Save</button>
      </div>
    </Modal>
  );
}

// Read-only per-record status columns shared by DataByUserTab and DataSetsTab — a simple Stamp
// once done, since these are just for viewing another user's progress, not acting on it (sending/
// calling stays on that user's own My Data tab).
function DataChannelStatus({ done, doneLabel }) {
  return done ? <Stamp tone="success">{doneLabel}</Stamp> : <span style={{ color:"var(--ink-soft)", fontSize:12 }}>—</span>;
}

// "data manager can see each user's list" — pick any sales user and view everything assigned to
// or owned by them, same shape as their own My Data tab but read-only (sending/calling stays with
// the owning user).
function DataByUserTab({ state }) {
  const salesUsers = state.employees.filter(e => e.active !== false && e.roles.some(r => ["sales_exec","sales_manager"].includes(r)));
  const [uid, setUid] = useState(salesUsers[0]?.id || "");
  const rows = state.dataRecords.filter(d =>
    (d.dataCategory === "Own" && d.dataOwner === uid) || (d.dataCategory === "Company" && d.assignedUser === uid)
  );
  const pg = usePagination(rows);

  return (
    <div>
      <div className="field" style={{ maxWidth: 320, marginBottom: 16 }}>
        <label>Salesperson</label>
        <select value={uid} onChange={e=>setUid(e.target.value)}>
          {salesUsers.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>
      <ReportTableCard title={`${state.employees.find(e=>e.id===uid)?.name || "—"}'s data`} empty={rows.length===0 ? "No data assigned to this user." : null} emptyIcon={Database}>
        <table className="agw-table">
          <thead><tr><th>#</th><th>Company</th><th>Contact</th><th>Mobile</th><th>Email</th><th>Category</th><th>Status</th><th>Email</th><th>WhatsApp</th><th>Call</th></tr></thead>
          <tbody>
            {pg.pageRows.map((d, i) => (
              <tr key={d.id}>
                <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{pg.start + i + 1}</td>
                <td>{d.companyName}<div className="mono" style={{fontSize:11,color:"var(--ink-soft)"}}>{d.id}</div></td>
                <td>{d.contactName}</td>
                <td className="mono" style={{fontSize:12}}>{d.mobile}</td>
                <td style={{fontSize:12}}>{d.email}</td>
                <td><span className="pill">{d.dataCategory}</span></td>
                <td><Stamp tone={statusTone(d.status)}>{d.status}</Stamp></td>
                <td><DataChannelStatus done={!!d.emailSentAt} doneLabel="Sent" /></td>
                <td><DataChannelStatus done={!!d.whatsappSentAt} doneLabel="Delivered" /></td>
                <td><DataChannelStatus done={!!d.callCompletedAt} doneLabel="Completed" /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <PaginationBar {...pg} />
      </ReportTableCard>
    </div>
  );
}

// "each set data can select and see report — final curated data — we can export." Data Set Name
// is just a free-text label set at Add Data/Import time (AddDataTab), so the set list here is
// derived from whatever distinct values actually show up on records, not a separately managed
// entity — deliberately simple, per how this was asked for.
function DataSetsTab({ state, dispatch }) {
  const datasetNames = [...new Set(state.dataRecords.map(d => d.datasetName).filter(Boolean))].sort();
  const [selected, setSelected] = useState(datasetNames[0] || "");
  const rows = selected ? state.dataRecords.filter(d => d.datasetName === selected) : [];
  const pg = usePagination(rows);

  const stats = {
    total: rows.length,
    emailSent: rows.filter(d=>d.emailSentAt).length,
    whatsappDelivered: rows.filter(d=>d.whatsappSentAt).length,
    callCompleted: rows.filter(d=>d.callCompletedAt).length,
    converted: rows.filter(d=>d.status==="Converted to Lead").length,
    archived: rows.filter(d=>d.status==="Archived").length,
  };

  const runExport = () => {
    const headers = ["ID","Company Name","Contact Person","Mobile","Email","Data Category","Status","Email Sent","WhatsApp Delivered","Call Completed","Assigned To"];
    const dataRows = rows.map(d=>[d.id, d.companyName, d.contactName, d.mobile, d.email, d.dataCategory, d.status,
      d.emailSentAt ? "Yes" : "No", d.whatsappSentAt ? "Yes" : "No", d.callCompletedAt ? "Yes" : "No",
      state.employees.find(e=>e.id===(d.assignedUser||d.dataOwner))?.name || ""]);
    exportCSV(`data-set-${selected.replace(/\s+/g,"-").toLowerCase()}.csv`, headers, dataRows);
    dispatch({ type:"LOG_DATA_EXPORT", exportedBy:"Data Manager", count: rows.length, purpose: `Data Set: ${selected}`, format: "CSV" });
  };

  if (datasetNames.length === 0) return <Empty icon={Database} text="No named data sets yet — give a data set a name in Add Data or Import to see it here." />;

  return (
    <div>
      <div className="field" style={{ maxWidth: 360, marginBottom: 16 }}>
        <label>Data set</label>
        <select value={selected} onChange={e=>setSelected(e.target.value)}>
          {datasetNames.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>

      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(6,1fr)", marginBottom: 18 }}>
        <div className="agw-card"><div className="kpi-label">Total</div><div className="kpi-value disp">{stats.total}</div></div>
        <div className="agw-card"><div className="kpi-label">Email sent</div><div className="kpi-value disp">{stats.emailSent}</div></div>
        <div className="agw-card"><div className="kpi-label">WhatsApp delivered</div><div className="kpi-value disp">{stats.whatsappDelivered}</div></div>
        <div className="agw-card"><div className="kpi-label">Call completed</div><div className="kpi-value disp">{stats.callCompleted}</div></div>
        <div className="agw-card"><div className="kpi-label">Converted to leads</div><div className="kpi-value disp">{stats.converted}</div></div>
        <div className="agw-card"><div className="kpi-label">Archived</div><div className="kpi-value disp">{stats.archived}</div></div>
      </div>

      <ReportTableCard title={selected} onExport={rows.length ? runExport : null} empty={rows.length===0 ? "No records in this data set." : null} emptyIcon={Database}>
        <table className="agw-table">
          <thead><tr><th>#</th><th>Company</th><th>Contact</th><th>Mobile</th><th>Email</th><th>Category</th><th>Assigned to</th><th>Status</th><th>Email</th><th>WhatsApp</th><th>Call</th></tr></thead>
          <tbody>
            {pg.pageRows.map((d, i) => (
              <tr key={d.id}>
                <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{pg.start + i + 1}</td>
                <td>{d.companyName}<div className="mono" style={{fontSize:11,color:"var(--ink-soft)"}}>{d.id}</div></td>
                <td>{d.contactName}</td>
                <td className="mono" style={{fontSize:12}}>{d.mobile}</td>
                <td style={{fontSize:12}}>{d.email}</td>
                <td><span className="pill">{d.dataCategory}</span></td>
                <td>{state.employees.find(e=>e.id===(d.assignedUser||d.dataOwner))?.name || "—"}</td>
                <td><Stamp tone={statusTone(d.status)}>{d.status}</Stamp></td>
                <td><DataChannelStatus done={!!d.emailSentAt} doneLabel="Sent" /></td>
                <td><DataChannelStatus done={!!d.whatsappSentAt} doneLabel="Delivered" /></td>
                <td><DataChannelStatus done={!!d.callCompletedAt} doneLabel="Completed" /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <PaginationBar {...pg} />
      </ReportTableCard>
    </div>
  );
}

function AddDataTab({ state, dispatch, role, userId }) {
  const canManage = role === "data_manager" || ADMIN_LIKE.includes(role);
  const blank = { companyName:"", contactName:"", mobile:"", email:"", reference:"", source:"", businessCategory:"", location:"", dataCategory:"Own", datasetName:"", assignTo:"" };
  const [form, setForm] = useState(blank);
  const [dupError, setDupError] = useState(null);
  const [importResult, setImportResult] = useState(null);
  // Same pool DataPoolTab's Assign draws from — a data set can be handed straight to a rep at
  // upload time instead of always landing in the pool for a separate assign step afterward.
  const assignableUsers = state.employees.filter(e => e.active !== false && e.roles.some(r => ["sales_exec","sales_manager"].includes(r)));

  const submit = () => {
    const dup = findDuplicateDataRecord(state.dataRecords, form);
    if (dup) { setDupError(`Duplicate Data Already Exists (matches ${dup.id} — ${dup.companyName})`); return; }
    dispatch({ type:"ADD_DATA_RECORD", payload: { ...form, dataOwner: form.dataCategory==="Own" ? userId : null, createdBy: userId } });
    setForm(blank); setDupError(null);
  };

  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");

  // Parsing and dedup happen server-side (the same logic the manual "Add data" form's duplicate
  // check runs against) so this only ever dedupes against records this browser has actually
  // loaded — a sales_exec's local state.dataRecords is scoped to their own data, so a client-side
  // check here would miss company-wide duplicates and silently let them through.
  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setImporting(true);
    setImportError("");
    setImportResult(null);
    try {
      const result = await dispatch({ type:"IMPORT_DATA_RECORDS", file, dataCategory: form.dataCategory, datasetName: form.datasetName, assignTo: form.assignTo });
      setImportResult(result);
    } catch (err) {
      setImportError(err instanceof ApiError ? err.message : "Import failed — please try again.");
    } finally {
      setImporting(false);
    }
  };

  const downloadSampleTemplate = () => {
    const headers = ["Company Name","Contact Person Name","Mobile Number","Email Address","Reference","Source","Business Category","Location"];
    const sampleRow = ["Al Waha Trading","Ahmed Al Sayed","+974 5511 2233","ahmed@alwaha.qa","Referred by Sameer","LinkedIn","Trading","Doha"];
    const ws = XLSX.utils.aoa_to_sheet([headers, sampleRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Data");
    XLSX.writeFile(wb, "data-import-sample.xlsx");
  };

  return (
    <div className="agw-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 18 }}>
      <div className="agw-card">
        <strong style={{ fontSize:14 }}>Add data manually</strong>
        {dupError && <div className="side-note" style={{ borderColor:"#EFC3BC", background:"var(--danger-tint)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{dupError}</div>}
        <div className="field" style={{ marginTop:10 }}><label>Data Set Name (optional)</label><input value={form.datasetName} onChange={e=>setForm({...form,datasetName:e.target.value})} placeholder="e.g. August Trade Fair List" /></div>
        <div className="row2">
          <div className="field"><label>Company Name</label><input value={form.companyName} onChange={e=>setForm({...form,companyName:e.target.value})} /></div>
          <div className="field"><label>Contact Person Name</label><input value={form.contactName} onChange={e=>setForm({...form,contactName:e.target.value})} /></div>
        </div>
        <div className="row2">
          <div className="field"><label>Mobile Number</label><input value={form.mobile} onChange={e=>setForm({...form,mobile:e.target.value})} placeholder="+974 ..." /></div>
          <div className="field"><label>Email Address</label><input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} /></div>
        </div>
        <div className="row2">
          <div className="field"><label>Reference</label><input value={form.reference} onChange={e=>setForm({...form,reference:e.target.value})} /></div>
          <div className="field"><label>Source</label><input value={form.source} onChange={e=>setForm({...form,source:e.target.value})} placeholder="LinkedIn, Trade directory..." /></div>
        </div>
        <div className="row2">
          <div className="field"><label>Business Category</label><input value={form.businessCategory} onChange={e=>setForm({...form,businessCategory:e.target.value})} /></div>
          <div className="field"><label>Location (optional)</label><input value={form.location} onChange={e=>setForm({...form,location:e.target.value})} /></div>
        </div>
        {canManage && (
          <div className="row2">
            <div className="field"><label>Data Category</label>
              <select value={form.dataCategory} onChange={e=>setForm({...form,dataCategory:e.target.value})}>
                <option value="Own">Own Data</option>
                <option value="Company">Company Provided Data</option>
              </select>
            </div>
            {form.dataCategory === "Company" && (
              <div className="field"><label>Assign to (optional)</label>
                <select value={form.assignTo} onChange={e=>setForm({...form,assignTo:e.target.value})}>
                  <option value="">— Leave in pool —</option>
                  {assignableUsers.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
            )}
          </div>
        )}
        <button className="btn btn-primary" disabled={!form.companyName || (!form.mobile && !form.email)} onClick={submit}>Add data</button>
      </div>

      <div className="agw-card">
        <strong style={{ fontSize:14 }}>Import from Excel</strong>
        <p className="modal-sub">Upload a .xlsx, .xls or .csv file. Duplicate records (matched by mobile, email, or company name) are skipped automatically — the entire database stays duplicate-free.</p>
        <button className="btn btn-sm btn-ghost" onClick={downloadSampleTemplate} style={{ marginBottom:10 }}>
          <Download size={13} /> Download sample template
        </button>
        <div className="field"><label>Data Set Name (optional)</label><input value={form.datasetName} onChange={e=>setForm({...form,datasetName:e.target.value})} placeholder="e.g. August Trade Fair List" /></div>
        {canManage && (
          <div className="row2">
            <div className="field"><label>Import as</label>
              <select value={form.dataCategory} onChange={e=>setForm({...form,dataCategory:e.target.value})}>
                <option value="Own">Own Data</option>
                <option value="Company">Company Provided Data</option>
              </select>
            </div>
            {form.dataCategory === "Company" && (
              <div className="field"><label>Assign to (optional)</label>
                <select value={form.assignTo} onChange={e=>setForm({...form,assignTo:e.target.value})}>
                  <option value="">— Leave in pool —</option>
                  {assignableUsers.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
            )}
          </div>
        )}
        <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} disabled={importing} />
        {importing && <div className="side-note" style={{ marginTop:12 }}>Importing…</div>}
        {importError && <div className="side-note" style={{ marginTop:12, color:"var(--danger)" }}><AlertTriangle size={13} style={{verticalAlign:-2,marginRight:4}}/>{importError}</div>}
        {importResult && (
          <div className="side-note" style={{ marginTop:12 }}>
            {importResult.total} row{importResult.total!==1?"s":""} read — {importResult.imported} imported, {importResult.duplicates} duplicate{importResult.duplicates!==1?"s":""} skipped.
          </div>
        )}
      </div>
    </div>
  );
}

function ArchivedDataTab({ state, dispatch }) {
  const rows = state.dataRecords.filter(d => d.status === "Archived");
  const pg = usePagination(rows);
  return (
    <ReportTableCard title="Archived data" empty={rows.length===0 ? "No archived records." : null} emptyIcon={ArchiveX}
      onExport={rows.length ? ()=>exportCSV("archived-data.csv", ["ID","Company","Contact","Mobile","Email","Reason","Category"],
        rows.map(d=>[d.id,d.companyName,d.contactName,d.mobile,d.email,d.archivedReason,d.dataCategory])) : null}>
      <table className="agw-table">
        <thead><tr><th>#</th><th>Company</th><th>Contact</th><th>Mobile</th><th>Email</th><th>Reason</th><th>Category</th></tr></thead>
        <tbody>
          {pg.pageRows.map((d, i) => (
            <tr key={d.id}>
              <td className="mono" style={{fontSize:12, color:"var(--ink-soft)"}}>{pg.start + i + 1}</td>
              <td>{d.companyName}</td><td>{d.contactName}</td>
              <td className="mono" style={{fontSize:12}}>{d.mobile}</td><td style={{fontSize:12}}>{d.email}</td>
              <td><Stamp tone="danger">{d.archivedReason}</Stamp></td>
              <td><span className="pill">{d.dataCategory}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <PaginationBar {...pg} />
    </ReportTableCard>
  );
}

function DataTemplatesTab({ state, dispatch }) {
  const [subject, setSubject] = useState(state.dataSettings.emailTemplate.subject);
  const [body, setBody] = useState(state.dataSettings.emailTemplate.body);
  const [waBody, setWaBody] = useState(state.dataSettings.whatsappTemplate.body);
  return (
    <div className="agw-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 18 }}>
      <div className="agw-card">
        <strong style={{ fontSize:14 }}>Default email template</strong>
        <div className="field" style={{ marginTop:10 }}><label>Subject</label><input value={subject} onChange={e=>setSubject(e.target.value)} /></div>
        <div className="field"><label>Message</label><textarea rows={8} value={body} onChange={e=>setBody(e.target.value)} /></div>
        <button className="btn btn-primary" onClick={()=>dispatch({type:"UPDATE_DATA_SETTINGS", payload:{emailTemplate:{subject,body}}})}>Save email template</button>
      </div>
      <div className="agw-card">
        <strong style={{ fontSize:14 }}>Default WhatsApp template</strong>
        <div className="field" style={{ marginTop:10 }}><label>Message</label><textarea rows={10} value={waBody} onChange={e=>setWaBody(e.target.value)} /></div>
        <button className="btn btn-primary" onClick={()=>dispatch({type:"UPDATE_DATA_SETTINGS", payload:{whatsappTemplate:{body:waBody}}})}>Save WhatsApp template</button>
      </div>
      <BulkEmailTemplateCard />
    </div>
  );
}

function DataSettingsTab({ state, dispatch }) {
  const s = state.dataSettings;
  const [form, setForm] = useState({ dailyEmailTarget:s.dailyEmailTarget, dailyWhatsappTarget:s.dailyWhatsappTarget, dailyCallTarget:s.dailyCallTarget,
    emailIntervalMinutes:s.emailIntervalMinutes, whatsappIntervalMinutes:s.whatsappIntervalMinutes,
    recyclingEnabled:s.recyclingEnabled, recyclingDays:s.recyclingDays });
  return (
    <div className="agw-card" style={{ maxWidth: 560 }}>
      <strong style={{ fontSize:14 }}>Daily outreach targets</strong>
      <div className="row3" style={{ marginTop:10 }}>
        <div className="field"><label>Daily email target</label><input type="number" value={form.dailyEmailTarget} onChange={e=>setForm({...form,dailyEmailTarget:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
        <div className="field"><label>Daily WhatsApp target</label><input type="number" value={form.dailyWhatsappTarget} onChange={e=>setForm({...form,dailyWhatsappTarget:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
        <div className="field"><label>Daily call target</label><input type="number" value={form.dailyCallTarget} onChange={e=>setForm({...form,dailyCallTarget:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Email interval (minutes)</label><input type="number" value={form.emailIntervalMinutes} onChange={e=>setForm({...form,emailIntervalMinutes:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
        <div className="field"><label>WhatsApp interval (minutes)</label><input type="number" value={form.whatsappIntervalMinutes} onChange={e=>setForm({...form,whatsappIntervalMinutes:(e.target.value === "" ? "" : Number(e.target.value))})} /></div>
      </div>
      <div style={{ borderTop:"1px solid var(--hair)", marginTop:14, paddingTop:14 }}>
        <strong style={{ fontSize:14 }}>Data recycling</strong>
        <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, marginTop:10 }}>
          <input type="checkbox" checked={form.recyclingEnabled} onChange={e=>setForm({...form,recyclingEnabled:e.target.checked})} />
          Enable recycling
        </label>
        <div className="field" style={{ marginTop:8 }}><label>Recycling period (days)</label><input type="number" value={form.recyclingDays} onChange={e=>setForm({...form,recyclingDays:(e.target.value === "" ? "" : Number(e.target.value))})} disabled={!form.recyclingEnabled} /></div>
      </div>
      <button className="btn btn-primary" style={{ marginTop:14 }} onClick={()=>dispatch({type:"UPDATE_DATA_SETTINGS", payload:form})}>Save settings</button>
    </div>
  );
}

function DataReportsTab({ state, dispatch }) {
  const records = state.dataRecords;
  const total = records.length;
  const ownData = records.filter(d=>d.dataCategory==="Own").length;
  const companyPool = records.filter(d=>d.dataCategory==="Company" && !d.assignedUser && d.status!=="Archived" && d.status!=="Converted to Lead").length;
  const assignedData = records.filter(d=>d.dataCategory==="Company" && d.assignedUser).length;
  const archivedData = records.filter(d=>d.status==="Archived").length;
  const convertedLeads = records.filter(d=>d.status==="Converted to Lead").length;
  const emailSent = records.filter(d=>d.emailSentAt).length;
  const whatsappSent = records.filter(d=>d.whatsappSentAt).length;

  const userRows = state.employees.filter(e=>e.active !== false && e.roles.some(r=>["sales_exec","sales_manager"].includes(r))).map(e => {
    const act = todayDataActivity(e, state);
    return { e, own: records.filter(d=>d.dataCategory==="Own" && d.dataOwner===e.id).length,
      assigned: records.filter(d=>d.dataCategory==="Company" && d.assignedUser===e.id).length,
      emailsToday: act.emailsSent, whatsappsToday: act.whatsappsSent, callsToday: act.callsCompleted };
  });

  const [exportScope, setExportScope] = useState("All Data");
  const [exportFormat, setExportFormat] = useState("CSV");

  const runExport = () => {
    let rows = records;
    if (exportScope === "Own Data") rows = records.filter(d=>d.dataCategory==="Own");
    if (exportScope === "Company Data") rows = records.filter(d=>d.dataCategory==="Company");
    if (exportScope === "Interested Data") rows = records.filter(d=>d.status==="Interested");
    if (exportScope === "Converted Data") rows = records.filter(d=>d.status==="Converted to Lead");
    if (exportScope === "Clean Data Only") rows = records.filter(d=>d.status!=="Archived");

    const headers = ["ID","Company Name","Contact Person","Mobile","Email","Reference","Source","Business Category","Location","Data Category","Status","Created Date"];
    const dataRows = rows.map(d=>[d.id,d.companyName,d.contactName,d.mobile,d.email,d.reference,d.source,d.businessCategory,d.location,d.dataCategory,d.status,fmtDate(d.createdDate)]);
    const filename = `data-export-${exportScope.replace(/\s+/g,"-").toLowerCase()}`;

    if (exportFormat === "CSV") {
      exportCSV(`${filename}.csv`, headers, dataRows);
    } else {
      const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Data");
      XLSX.writeFile(wb, `${filename}.xlsx`);
    }
    dispatch({ type:"LOG_DATA_EXPORT", exportedBy:"Data Manager", count: rows.length, purpose: exportScope, format: exportFormat });
  };

  return (
    <div>
      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(4,1fr)", marginBottom: 12 }}>
        <div className="agw-card"><div className="kpi-label">Total data</div><div className="kpi-value disp">{total}</div></div>
        <div className="agw-card"><div className="kpi-label">Own data</div><div className="kpi-value disp">{ownData}</div></div>
        <div className="agw-card"><div className="kpi-label">Company Data Pool</div><div className="kpi-value disp">{companyPool}</div></div>
        <div className="agw-card"><div className="kpi-label">Assigned data</div><div className="kpi-value disp">{assignedData}</div></div>
      </div>
      <div className="agw-grid" style={{ gridTemplateColumns: "repeat(4,1fr)", marginBottom: 18 }}>
        <div className="agw-card"><div className="kpi-label">Archived data</div><div className="kpi-value disp">{archivedData}</div></div>
        <div className="agw-card"><div className="kpi-label">Converted to leads</div><div className="kpi-value disp">{convertedLeads}</div></div>
        <div className="agw-card"><div className="kpi-label">Emails sent</div><div className="kpi-value disp">{emailSent}</div></div>
        <div className="agw-card"><div className="kpi-label">WhatsApp sent</div><div className="kpi-value disp">{whatsappSent}</div></div>
      </div>

      <ReportTableCard title="User activity">
        <table className="agw-table">
          <thead><tr><th>User</th><th>Own data</th><th>Company assigned</th><th>Emails today</th><th>WhatsApp today</th><th>Calls today</th></tr></thead>
          <tbody>
            {userRows.map(r => (
              <tr key={r.e.id}>
                <td style={{whiteSpace:"nowrap"}}><span style={{display:"inline-flex",alignItems:"center",gap:8}}><span className="avatar">{r.e.initials}</span>{r.e.name}</span></td>
                <td>{r.own}</td><td>{r.assigned}</td><td>{r.emailsToday}</td><td>{r.whatsappsToday}</td><td>{r.callsToday}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>

      <div className="agw-card" style={{ marginTop: 18 }}>
        <strong style={{ fontSize:14 }}>Export data for marketing</strong>
        <div className="row2" style={{ marginTop:10 }}>
          <div className="field"><label>Scope</label>
            <select value={exportScope} onChange={e=>setExportScope(e.target.value)}>
              {["All Data","Own Data","Company Data","Interested Data","Converted Data","Clean Data Only"].map(o=><option key={o}>{o}</option>)}
            </select>
          </div>
          <div className="field"><label>Format</label>
            <select value={exportFormat} onChange={e=>setExportFormat(e.target.value)}>
              <option>CSV</option><option>Excel</option>
            </select>
          </div>
        </div>
        <button className="btn btn-primary" onClick={runExport}><Download size={14}/> Export</button>
      </div>

      <ReportTableCard title="Export history" empty={state.dataExportHistory.length===0 ? "No exports yet." : null}>
        <table className="agw-table">
          <thead><tr><th>Exported by</th><th>Date</th><th>Records</th><th>Purpose</th><th>Format</th></tr></thead>
          <tbody>
            {state.dataExportHistory.map(x => (
              <tr key={x.id}><td>{x.exportedBy}</td><td className="mono" style={{fontSize:12}}>{fmtDate(x.exportDate)}</td><td>{x.count}</td><td>{x.purpose}</td><td>{x.format}</td></tr>
            ))}
          </tbody>
        </table>
      </ReportTableCard>
    </div>
  );
}
