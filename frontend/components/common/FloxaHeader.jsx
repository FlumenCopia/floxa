"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentConsultant, logoutConsultant, subscribeToConsultantChange, clearCurrentConsultantCache } from "@/lib/authApi";
import { getProjects, getConsultantActivities, markConsultantActivitiesRead, markProjectActivitiesRead, invalidateConsultantActivitiesCache } from "@/lib/projectApi";
import { showError, showSuccess, showInfo, showWarning } from "@/lib/toast";
import {
  LayoutDashboard,
  FolderKanban,
  Compass,
  Sparkles,
  BarChart3,
  ExternalLink,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  Search,
  User,
  Video,
  Phone,
  PhoneOff,
  MessageSquare,
  CheckCheck,
  ArrowRight,
  Download,
} from "lucide-react";
import { usePwaInstall } from "@/lib/pwa";
import ThemeToggle from "@/components/common/ThemeToggle";
import { supportSocket } from "@/services/supportSocketService";
import { webRTCService } from "@/services/webRTCService";
import { chatService } from "@/services/chatService";
import { VideoCallModal } from "@/components/client-portal/VideoCallModal";
import "@/components/client-portal/ClientPortal.css";
import "@/components/dashboard/ConsultantTour.css";

const primaryNavItems = [
  { label: "DASHBOARD", icon: "grid", route: "/" },
  { label: "PROJECTS", icon: "mail", route: "/project" },
  { label: "CHAT", icon: "chat", route: "/chat" },
  { label: "DISCOVERY", icon: "search", route: "/discovery" },
  { label: "AI SUITE", icon: "star", route: "/ai-suite" },
  { label: "ANALYTICS", icon: "chart", route: "/analytics" },
];

const clientNavItems = [{ label: "CLIENT PORTAL", icon: "portal", route: "/client-portal" }];

const accountNavItems = [{ label: "SETTINGS", icon: "settings", route: "/settings" }];

const mobileTabItems = [
  { label: "Home", icon: "grid", route: "/" },
  { label: "Projects", icon: "mail", route: "/project" },
  { label: "Chat", icon: "chat", route: "/chat" },
  { label: "AI", icon: "star", route: "/ai-suite" },
  { label: "Portal", icon: "portal", route: "/client-portal" },
  { label: "Settings", icon: "settings", route: "/settings" },
];

const notificationTabByAction = {
  client_help_requested: "overview",
  client_help_resolved: "overview",
  client_profile_submitted: "overview",
  client_profile_updated: "overview",
  discovery_submitted: "overview",
  discovery_updated: "overview",
  moodboard_selected: "moodboards",
  moodboard_feedback_submitted: "moodboards",
  moodboard_shared: "moodboards",
  moodboard_created: "moodboards",
  concept_approved: "concepts",
  concept_changes_requested: "concepts",
  concept_shared: "concepts",
  concept_created: "concepts",
  agreement_uploaded: "agreement",
  agreement_updated: "agreement",
  agreement_removed: "agreement",
  agreement_opened: "agreement",
  agreement_downloaded: "agreement",
  agreement_signed: "agreement",
  agreement_accepted: "agreement",
  agreement_shared: "agreement",
  agreement_draft_generated: "agreement",
  deliverable_uploaded: "deliverables",
  deliverable_shared: "deliverables",
  deliverable_reshared: "deliverables",
  deliverable_removed: "deliverables",
  deliverable_downloaded: "deliverables",
  deliverable_accepted: "deliverables",
  project_signed_off: "deliverables",
  payment_requested: "payments",
  payment_received: "payments",
  payment_paid: "payments",
  project_created: "overview",
  account_reactivated: "overview",
};

let cachedConsultant = null;
let hasValidatedSession = false;

// Global toast debounce tracker to suppress identical duplicate toasts
const recentToastTimestamps = new Map();

function showDebouncedToast(message, options = {}) {
  if (!message) return;
  const normalizedKey = String(message).trim();
  const now = Date.now();
  const lastTime = recentToastTimestamps.get(normalizedKey) || 0;

  // Suppress if identical notification was shown within the last 4 seconds
  if (now - lastTime < 4000) {
    return;
  }

  recentToastTimestamps.set(normalizedKey, now);

  // Evict older entries to keep memory low
  if (recentToastTimestamps.size > 50) {
    for (const [key, ts] of recentToastTimestamps.entries()) {
      if (now - ts > 30000) recentToastTimestamps.delete(key);
    }
  }

  showSuccess(message, {
    toastId: `toast-${normalizedKey.slice(0, 40)}`,
    ...options,
  });
}

function getNotificationProjectId(notification) {
  const pid =
    notification?.project_id ||
    notification?.projectId ||
    (typeof notification?.project === "string" ? notification.project : notification?.project?.id || notification?.project?._id) ||
    notification?.metadata?.project_id ||
    notification?.metadata?.projectId ||
    notification?.metadata?.project?.id ||
    notification?.metadata?.project?._id;
  return pid ? String(pid) : null;
}

function formatRelativeTimeString(value, unit) {
  return `${value} ${unit}${value === 1 ? "" : "s"} ago`;
}

function getRelativeTime(timestamp) {
  if (!timestamp) {
    return "Recently";
  }

  const createdTime = new Date(timestamp).getTime();

  if (Number.isNaN(createdTime)) {
    return "Recently";
  }

  const elapsedMs = Date.now() - createdTime;

  if (elapsedMs < 60000) {
    return "Just now";
  }

  const minutes = Math.floor(elapsedMs / 60000);

  if (minutes < 60) {
    return formatRelativeTimeString(minutes, "min");
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return formatRelativeTimeString(hours, "hour");
  }

  const days = Math.floor(hours / 24);

  if (days < 30) {
    return formatRelativeTimeString(days, "day");
  }

  const months = Math.floor(days / 30);

  if (months < 12) {
    return formatRelativeTimeString(months, "month");
  }

  const years = Math.floor(months / 12);
  return formatRelativeTimeString(years, "year");
}

function Icon({ type, size, strokeWidth }) {
  switch (type) {
    case "grid":
      return <LayoutDashboard size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    case "mail":
      return <FolderKanban size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    case "chat":
      return <MessageSquare size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    case "search":
      return <Compass size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    case "star":
      return <Sparkles size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    case "chart":
      return <BarChart3 size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    case "portal":
      return <ExternalLink size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    case "settings":
      return <Settings size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    case "bell":
      return <Bell size={size || 24} strokeWidth={strokeWidth || 2} />;
    case "logout":
      return <LogOut size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    case "download":
      return <Download size={size || 16} strokeWidth={strokeWidth || 1.8} />;
    default:
      return <LayoutDashboard size={size || 16} strokeWidth={strokeWidth || 1.8} />;
  }
}

function NavItem({ item, onClick }) {
  const content = (
    <>
      <Icon type={item.icon} />
      <span className="nav-label-wrap">
        <span>{item.label}</span>
        {item.dot ? (
          <span
            className={`nav-dot ${item.dotClass || ""}`.trim()}
            aria-hidden="true"
            title={item.dotTitle || undefined}
          />
        ) : null}
      </span>
      {!item.dot && item.badge ? (
        <span className={`nav-badge ${item.badgeClass || ""}`.trim()}>{item.badge}</span>
      ) : null}
    </>
  );

  const tourAttr = item.label ? item.label.toLowerCase().trim().replace(/\s+/g, "-") : undefined;

  if (item.route) {
    return (
      <Link
        href={item.route}
        className={`nav-item ${item.active ? "active" : ""}`.trim()}
        onClick={onClick}
        data-tour={tourAttr}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      className={`nav-item ${item.active ? "active" : ""}`.trim()}
      type="button"
      onClick={onClick}
      data-tour={tourAttr}
    >
      {content}
    </button>
  );
}

function MobileTabItem({ item, onClick }) {
  const content = (
    <>
      <Icon type={item.icon} />
      <span className="nav-label-wrap">
        <span>{item.label}</span>
        {item.dot ? (
          <span
            className={`nav-dot ${item.dotClass || ""}`.trim()}
            aria-hidden="true"
            title={item.dotTitle || undefined}
          />
        ) : null}
      </span>
      {!item.dot && item.badge ? (
        <span className={`nav-badge ${item.badgeClass || ""}`.trim()}>{item.badge}</span>
      ) : null}
    </>
  );

  if (item.route) {
    return (
      <Link
        href={item.route}
        className={`mobile-tab-item ${item.active ? "active" : ""}`.trim()}
        onClick={onClick}
      >
        {content}
      </Link>
    );
  }

  return (
    <button className={`mobile-tab-item ${item.active ? "active" : ""}`.trim()} type="button" onClick={onClick}>
      {content}
    </button>
  );
}

/**
 * @param {Object} [props]
 * @param {import("react").ReactNode} [props.children]
 * @param {string} [props.title]
 * @param {string} [props.activeNav]
 * @param {any} [props.project]
 * @param {string} [props.projectId]
 * @param {number} [props.notificationCount]
 * @param {any[]} [props.notifications]
 * @param {boolean} [props.notificationsLoading]
 * @param {any[]} [props.readActivityIds]
 * @param {((notification?: any) => void)} [props.onNotificationClick]
 * @param {(() => void | Promise<void>)} [props.onNotificationsOpen]
 * @param {(() => void | Promise<void>)} [props.onMarkNotificationsRead]
 */
export default function Floxaheader({
  children,
  title = "Dashboard",
  activeNav = "Dashboard",
  project = null,
  projectId = null,
  notificationCount = 0,
  notifications = [],
  notificationsLoading = false,
  readActivityIds = [],
  onNotificationClick = undefined,
  onNotificationsOpen = undefined,
  onMarkNotificationsRead = undefined,
}) {
  const router = useRouter();
  const { isInstalled, promptInstall } = usePwaInstall();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentProjectSearch = searchParams.get("search") || "";
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAuthChecked, setIsAuthChecked] = useState(() => hasValidatedSession);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [headerNotifications, setHeaderNotifications] = useState([]);
  const [headerNotificationsLoading, setHeaderNotificationsLoading] = useState(false);
  const [consultant, setConsultant] = useState(cachedConsultant);
  const [projectSearch, setProjectSearch] = useState(() => searchParams.get("search") || "");
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const notificationsRequestRef = useRef(false);
  const resolvedActiveNav = pathname === "/project" ? "Projects" : pathname === "/chat" ? "Chat" : activeNav;
  const rawNotifications = headerNotifications.length ? headerNotifications : notifications;
  const visibleNotifications = rawNotifications.filter(
    (notification) => notification && notification.visible_to_consultant !== false && notification.actor_type !== "consultant"
  );
  const visibleNotificationsLoading = headerNotificationsLoading || notificationsLoading;
  const visibleNotificationCount = rawNotifications.length
    ? visibleNotifications.filter((notification) => !notification.is_read).length
    : notificationCount;

  const unreadHelpNotifications = (headerNotifications.length ? headerNotifications : notifications).filter(
    (notification) => !notification.is_read && notification.action === "client_help_requested"
  );
  const unreadHelpCount = unreadHelpNotifications.length;
  const latestHelpNotification = unreadHelpNotifications[0] || null;

  const resolvedPrimaryNavItems = primaryNavItems.map((item) => ({
    ...item,
    active: item.label.toLowerCase() === resolvedActiveNav.toLowerCase(),
    dot: item.label === "PROJECTS" && visibleNotificationCount > 0,
    badge:
      item.label === "CHAT" && unreadChatCount > 0
        ? unreadChatCount
        : item.label !== "PROJECTS" && item.badge
          ? item.badge
          : null,
    badgeClass:
      item.label === "CHAT"
        ? "nav-badge-chat"
        : item.badgeClass,
  }));

  const resolvedClientNavItems = clientNavItems.map((item) => {
    if (item.label === "CLIENT PORTAL") {
      let portalRoute = item.route;
      if (latestHelpNotification) {
        let portalToken = latestHelpNotification.portal_token || latestHelpNotification.metadata?.portal_token;
        let pageId = latestHelpNotification.page_id || latestHelpNotification.metadata?.page_id;
        let projectId = latestHelpNotification.project_id || latestHelpNotification.metadata?.project_id;

        if (!portalToken && typeof latestHelpNotification.metadata === "string") {
          try {
            const parsed = JSON.parse(latestHelpNotification.metadata);
            portalToken = parsed?.portal_token;
            pageId = pageId || parsed?.page_id;
            projectId = projectId || parsed?.project_id;
          } catch {}
        }

        const stepMatch = String(pageId || "").match(/\d+/);
        const stepParam = stepMatch ? `&step=${stepMatch[0]}` : "";

        if (portalToken) {
          portalRoute = `/client-portal?token=${encodeURIComponent(portalToken)}&mode=consultant${stepParam}`;
        } else if (projectId) {
          portalRoute = `/client-portal?projectId=${encodeURIComponent(projectId)}&mode=consultant${stepParam}`;
        }
      }

      return {
        ...item,
        route: portalRoute,
        active: resolvedActiveNav?.toLowerCase() === "client portal",
        dot: unreadHelpCount > 0,
        dotClass: unreadHelpCount > 0 ? "nav-dot-help" : "",
        dotTitle: unreadHelpCount > 0 ? `Client requested help in portal (${unreadHelpCount})` : undefined,
      };
    }
    return item;
  });

  const resolvedMobileTabItems = mobileTabItems.map((item) => {
    let portalRoute = item.route;
    if (item.label.toLowerCase() === "portal" && latestHelpNotification) {
      let portalToken = latestHelpNotification.portal_token || latestHelpNotification.metadata?.portal_token;
      let pageId = latestHelpNotification.page_id || latestHelpNotification.metadata?.page_id;
      let projectId = latestHelpNotification.project_id || latestHelpNotification.metadata?.project_id;

      if (!portalToken && typeof latestHelpNotification.metadata === "string") {
        try {
          const parsed = JSON.parse(latestHelpNotification.metadata);
          portalToken = parsed?.portal_token;
          pageId = pageId || parsed?.page_id;
          projectId = projectId || parsed?.project_id;
        } catch {}
      }

      const stepMatch = String(pageId || "").match(/\d+/);
      const stepParam = stepMatch ? `&step=${stepMatch[0]}` : "";

      if (portalToken) {
        portalRoute = `/client-portal?token=${encodeURIComponent(portalToken)}&mode=consultant${stepParam}`;
      } else if (projectId) {
        portalRoute = `/client-portal?projectId=${encodeURIComponent(projectId)}&mode=consultant${stepParam}`;
      }
    }

    return {
      ...item,
      route: portalRoute,
      active:
        (resolvedActiveNav?.toLowerCase() === "dashboard" && item.label.toLowerCase() === "home") ||
        (resolvedActiveNav?.toLowerCase() === "projects" && item.label.toLowerCase() === "projects") ||
        (resolvedActiveNav?.toLowerCase() === "chat" && item.label.toLowerCase() === "chat") ||
        (resolvedActiveNav?.toLowerCase() === "ai suite" && item.label.toLowerCase() === "ai") ||
        (resolvedActiveNav?.toLowerCase() === "client portal" && item.label.toLowerCase() === "portal") ||
        (resolvedActiveNav?.toLowerCase() === "settings" && item.label.toLowerCase() === "settings"),
      dot:
        (item.label === "Projects" && visibleNotificationCount > 0) ||
        (item.label === "Portal" && unreadHelpCount > 0),
      dotClass: item.label === "Portal" && unreadHelpCount > 0 ? "nav-dot-help" : "",
      dotTitle: item.label === "Portal" && unreadHelpCount > 0 ? `Client requested help in portal (${unreadHelpCount})` : undefined,
      badge:
        item.label === "Chat" && unreadChatCount > 0
          ? unreadChatCount
          : item.label !== "Projects" && item.badge
            ? item.badge
            : null,
      badgeClass:
        item.label === "Chat"
          ? "nav-badge-chat"
          : item.badgeClass,
    };
  });

  useEffect(() => {
    let isMounted = true;
    chatService
      .fetchConversations()
      .then((data) => {
        if (isMounted && data?.conversations) {
          const totalUnread = data.conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
          setUnreadChatCount(totalUnread);
        }
      })
      .catch(() => { });

    const unsubChatMsg = supportSocket.on("chat_message_new", (msg) => {
      if (!isMounted) return;
      if (msg?.senderRole === "client") {
        setUnreadChatCount((prev) => prev + 1);
      }
    });

    const unsubChatRead = supportSocket.on("chat_messages_read", (data) => {
      if (!isMounted) return;
      if (data?.readBy === "consultant") {
        chatService
          .fetchConversations()
          .then((cdata) => {
            if (isMounted && cdata?.conversations) {
              const total = cdata.conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
              setUnreadChatCount(total);
            }
          })
          .catch(() => { });
      }
    });

    return () => {
      isMounted = false;
      unsubChatMsg();
      unsubChatRead();
    };
  }, []);

  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (consultant?.id) {
      supportSocket.connectConsultantNotifications({ consultantToken: "active", consultantId: consultant.id });
    }

    const unsubReject = webRTCService.on("call_rejected", ({ reason }) => {
      showInfo(reason || "Call was declined.");
    });

    const unsubTimeout = webRTCService.on("call_timeout", ({ message }) => {
      showWarning(message || "Call timed out.");
    });

    const unsubMediaErr = webRTCService.on("media_error", ({ message }) => {
      showError(message || "Media device error.");
    });

    const unsubDisc = webRTCService.on("call_disconnected", ({ message }) => {
      showInfo(message || "Call disconnected.");
    });

    const unsubFailed = webRTCService.on("call_failed", ({ message }) => {
      showError(message || "Call connection failed.");
    });

    const unsubCallErr = webRTCService.on("call_error", ({ message }) => {
      showError(message || "Call error occurred.");
    });

    return () => {
      unsubReject();
      unsubTimeout();
      unsubMediaErr();
      unsubDisc();
      unsubFailed();
      unsubCallErr();
    };
  }, []);

  useEffect(() => {
    const activeId = String(projectId || project?.id || "");
    if (!activeId) {
      return;
    }

    const readAt = new Date().toISOString();
    setHeaderNotifications((currentNotifications) =>
      currentNotifications.map((notification) => {
        const notifProjectId = String(
          notification.project_id ||
          (typeof notification.project === "object" ? notification.project?.id : notification.project) ||
          notification.metadata?.project_id ||
          ""
        );
        if (notifProjectId === activeId) {
          return {
            ...notification,
            is_read: true,
            read_at: notification.read_at || readAt,
          };
        }
        return notification;
      })
    );

    markProjectActivitiesRead(activeId).catch(() => { });
    supportSocket.markProjectRead?.({ projectId: activeId });
  }, [projectId, project?.id]);

  useEffect(() => {
    if (!readActivityIds.length) {
      return;
    }

    const readIdSet = new Set(readActivityIds);
    const readAt = new Date().toISOString();

    Promise.resolve().then(() => {
      setHeaderNotifications((currentNotifications) =>
        currentNotifications.map((notification) =>
          readIdSet.has(notification.id)
            ? {
              ...notification,
              is_read: true,
              read_at: notification.read_at || readAt,
            }
            : notification
        )
      );
    });
  }, [readActivityIds]);

  const markHeaderNotificationsRead = useCallback(() => {
    const readAt = new Date().toISOString();

    setHeaderNotifications((currentNotifications) =>
      currentNotifications.map((notification) => ({
        ...notification,
        is_read: true,
        read_at: notification.read_at || readAt,
      }))
    );
  }, []);

  const loadHeaderNotifications = useCallback(async ({ showLoading = false } = {}) => {
    if (notificationsRequestRef.current) {
      return;
    }

    notificationsRequestRef.current = true;

    if (showLoading) {
      setHeaderNotificationsLoading(true);
    }

    try {
      const data = await getConsultantActivities();
      setHeaderNotifications(Array.isArray(data) ? data : []);
    } catch (error) {
      console.warn("Failed to load consultant notifications:", error);
    } finally {
      notificationsRequestRef.current = false;

      if (showLoading) {
        setHeaderNotificationsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const unsubscribe = subscribeToConsultantChange((updated) => {
      if (isMounted) {
        setConsultant(updated);
      }
    });

    async function validateSession() {
      try {
        const currentConsultant = await getCurrentConsultant();
        cachedConsultant = currentConsultant;
        hasValidatedSession = true;

        if (!isMounted) {
          return;
        }

        setConsultant(currentConsultant);
        setIsAuthChecked(true);
      } catch (error) {
        console.error("Session validation failed:", error);
        cachedConsultant = null;
        hasValidatedSession = false;
        clearCurrentConsultantCache();
        localStorage.removeItem("consultant");
        router.replace("/login");
      }
    }

    validateSession();

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    if (!isAuthChecked) {
      return;
    }

    let isMounted = true;

    // Connect consultant global WebSocket notification listener
    const consultantJwt = typeof window !== "undefined" ? (localStorage.getItem("floxa_jwt") || localStorage.getItem("access") || "active") : "";
    supportSocket.connectConsultantNotifications({ consultantToken: consultantJwt, consultantId: consultant?.id });

    const initialLoadId = window.setTimeout(() => {
      if (isMounted) {
        loadHeaderNotifications({ showLoading: true });
      }
    }, 0);
    const intervalId = window.setInterval(() => {
      if (isMounted) {
        loadHeaderNotifications();
      }
    }, 30000);

    const unsubscribeLiveHelp = supportSocket.on("help_requested", (data) => {
      if (!isMounted) return;
      const clientName = data.client_name || "Client";
      const projectTitle = data.project_title ? ` (${data.project_title})` : "";
      const stepLabel = data.page_id || "a step";
      const questionText = data.question ? `: "${data.question}"` : "";

      const newNotification = {
        id: Date.now(),
        action: "client_help_requested",
        description: `${clientName}${projectTitle} needs help on ${stepLabel}${questionText}`,
        is_read: false,
        created_at: new Date().toISOString(),
        portal_token: data.portal_token,
        project_id: data.project_id,
        metadata: {
          portal_token: data.portal_token,
          project_id: data.project_id,
          page_id: data.page_id,
        },
      };

      setHeaderNotifications((current) => [newNotification, ...current]);
      showDebouncedToast(`${clientName} needs help on ${stepLabel}${questionText}`);
    });

    const unsubscribeLiveNotif = supportSocket.on("notification", (activity) => {
      if (!isMounted || !activity) return;

      invalidateConsultantActivitiesCache();

      setHeaderNotifications((current) => {
        const exists = current.some((n) => n.id === activity.id);
        if (exists) {
          return current.map((n) => (n.id === activity.id ? activity : n));
        }
        return [activity, ...current];
      });

      if (!activity.is_read && activity.actor_type !== "consultant") {
        showDebouncedToast(activity.description || "New project activity");
      }
    });

    const unsubscribeLiveHelpResolved = supportSocket.on("help_resolved", (data) => {
      if (!isMounted || !data?.project_id) return;
      const targetId = String(data.project_id);
      setHeaderNotifications((current) =>
        current.map((n) => {
          const pId = String(n.project_id || n.project || n.metadata?.project_id || "");
          if (pId === targetId && n.action === "client_help_requested") {
            return { ...n, is_read: true, read_at: new Date().toISOString() };
          }
          return n;
        })
      );
    });

    const unsubscribeProjectRead = supportSocket.on("project_read", (data) => {
      if (!isMounted || !data?.projectId) return;
      const targetId = String(data.projectId);
      setHeaderNotifications((current) =>
        current.map((n) => {
          const pId = String(n.project_id || (typeof n.project === "object" ? n.project?.id : n.project) || n.metadata?.project_id || "");
          if (pId === targetId) {
            return { ...n, is_read: true, read_at: new Date().toISOString() };
          }
          return n;
        })
      );
    });

    return () => {
      isMounted = false;
      window.clearTimeout(initialLoadId);
      window.clearInterval(intervalId);
      unsubscribeLiveHelp();
      unsubscribeLiveHelpResolved();
      unsubscribeProjectRead();
      unsubscribeLiveNotif();
    };
  }, [isAuthChecked, loadHeaderNotifications]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsSidebarOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  useEffect(() => {
    const searchValue = projectSearch.trim();

    if (!searchValue && pathname !== "/project") {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      if (searchValue) {
        const nextRoute = `/project?search=${encodeURIComponent(searchValue)}`;

        if (pathname !== "/project" || currentProjectSearch !== searchValue) {
          router.replace(nextRoute);
        }

        return;
      }

      if (pathname === "/project" && currentProjectSearch) {
        router.replace("/project");
      }
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [currentProjectSearch, pathname, projectSearch, router]);

  useEffect(() => {
    if (!isSidebarOpen) {
      document.body.style.removeProperty("overflow");
      return undefined;
    }

    document.body.style.overflow = "hidden";
    return () => document.body.style.removeProperty("overflow");
  }, [isSidebarOpen]);

  const closeSidebar = () => setIsSidebarOpen(false);
  const handleNavigation = (route, item) => {
    closeSidebar();
    if (item?.label === "CLIENT PORTAL" && latestHelpNotification?.id) {
      setHeaderNotifications((current) =>
        current.map((n) =>
          n.id === latestHelpNotification.id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
        )
      );
      const projectId = latestHelpNotification.project_id || latestHelpNotification.metadata?.project_id;
      if (projectId) {
        markProjectActivitiesRead(projectId, ["client_help_requested"]).catch(() => {});
      }
    }
  };


  const handleProjectSearch = (event) => {
    event.preventDefault();

    const searchValue = projectSearch.trim();

    if (searchValue) {
      router.replace(`/project?search=${encodeURIComponent(searchValue)}`);
      return;
    }

    router.replace("/project");
  };

  const handleNotificationViewAll = () => {
    setIsNotificationOpen(false);
    const firstNotification = visibleNotifications[0];

    if (onNotificationClick) {
      onNotificationClick(firstNotification);
      return;
    }

    const projectId = getNotificationProjectId(firstNotification);
    if (projectId) {
      router.push(`/discovery?projectId=${encodeURIComponent(projectId)}&tab=activity`);
      return;
    }

    router.push("/project");
  };

  const handleNotificationItemClick = async (notification) => {
    setIsNotificationOpen(false);

    const projectId = getNotificationProjectId(notification);

    if (notification?.id) {
      setHeaderNotifications((current) =>
        current.map((n) =>
          n.id === notification.id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
        )
      );

      if (projectId) {
        markProjectActivitiesRead(projectId, notification.action ? [notification.action] : undefined).catch(() => { });
      }
    }

    if (onNotificationClick) {
      onNotificationClick(notification);
      return;
    }

    const action = notification?.action;

    // Route chat messages directly to consultant chat view
    if (action === "chat_message_received" || action === "chat" || action === "message_received") {
      router.push("/chat");
      return;
    }

    // Route client live help requests directly to client portal in consultant mode
    if (action === "client_help_requested") {
      let portalToken = notification?.portal_token || notification?.metadata?.portal_token;
      let pageId = notification?.page_id || notification?.metadata?.page_id;

      if (!portalToken && typeof notification?.metadata === "string") {
        try {
          const parsed = JSON.parse(notification.metadata);
          portalToken = parsed?.portal_token;
          pageId = pageId || parsed?.page_id;
        } catch {}
      }

      const stepMatch = String(pageId || "").match(/\d+/);
      const stepParam = stepMatch ? `&step=${stepMatch[0]}` : "";

      if (portalToken) {
        router.push(`/client-portal?token=${encodeURIComponent(portalToken)}&mode=consultant${stepParam}`);
        return;
      }

      if (projectId) {
        router.push(`/client-portal?projectId=${encodeURIComponent(projectId)}&mode=consultant${stepParam}`);
        return;
      }
    }

    const tab = (action && notificationTabByAction[action]) || "overview";

    if (projectId) {
      router.push(`/discovery?projectId=${encodeURIComponent(projectId)}&tab=${tab}`);
      return;
    }

    // Always keep consultant within consultant portal
    router.push("/project");
  };

  const handleNotificationToggle = async () => {
    const nextOpen = !isNotificationOpen;
    setIsNotificationOpen(nextOpen);

    if (nextOpen && onNotificationsOpen && typeof onNotificationsOpen === "function") {
      try {
        await onNotificationsOpen();
      } catch (error) {
        console.error("Failed to call onNotificationsOpen:", error);
      }
    }
  };

  const handleMarkAllRead = async () => {
    markHeaderNotificationsRead();

    try {
      await markConsultantActivitiesRead();
      invalidateConsultantActivitiesCache();
    } catch (error) {
      console.error("Failed to mark consultant notifications as read:", error);
      await loadHeaderNotifications();
    }

    if (onMarkNotificationsRead && typeof onMarkNotificationsRead === "function") {
      try {
        await onMarkNotificationsRead();
      } catch (error) {
        console.error("Failed in custom onMarkNotificationsRead:", error);
      }
    }
  };

  const handleOpenLogoutModal = () => {
    setIsLogoutModalOpen(true);
  };

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logoutConsultant();
      showSuccess("Logout successful.");
    } catch (error) {
      console.error("Logout failed:", error);
      showError(error?.detail || "Logout failed.");
    } finally {
      setIsLoggingOut(false);
      setIsLogoutModalOpen(false);
      localStorage.removeItem("consultant");
      setHeaderNotifications([]);
      closeSidebar();
      router.push("/login");
    }
  };

  useEffect(() => {
    if (!isLogoutModalOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isLoggingOut) {
        setIsLogoutModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isLogoutModalOpen, isLoggingOut]);

  if (!isAuthChecked) {
    return null;
  }

  return (
    <>
      <div
        className={`sidebar-overlay ${isSidebarOpen ? "open" : ""}`.trim()}
        onClick={closeSidebar}
        aria-hidden="true"
      />

      <nav className={`sidebar ${isSidebarOpen ? "open" : ""}`.trim()}>
        <div className="logo-area">
          <div className="logo-header">
            <div className="logo">
              <img src="/image/FLOXA_log.png" alt="FLOXA" className="logo-img" />
            </div>
            <button
              className="sidebar-close-btn"
              type="button"
              aria-label="Close navigation"
              onClick={closeSidebar}
            >
              <X size={20} strokeWidth={2} />
            </button>
          </div>
          <div className="logo-tag">Brand Discovery Platform</div>
        </div>

        <div className="nav-section">
          <div className="nav-lbl">Workspace</div>
          {resolvedPrimaryNavItems.map((item) => (
            <NavItem key={item.label} item={item} onClick={() => handleNavigation(item.route)} />
          ))}
        </div>

        <div className="nav-section">
          <div className="nav-lbl">Client</div>
          {resolvedClientNavItems.map((item) => (
            <NavItem key={item.label} item={item} onClick={() => handleNavigation(item.route, item)} />
          ))}
        </div>

        <div className="nav-section">
          <div className="nav-lbl">Account</div>
          {accountNavItems.map((item) => (
            <NavItem key={item.label} item={item} onClick={() => handleNavigation(item.route)} />
          ))}
          <NavItem item={{ label: "LOGOUT", icon: "logout" }} onClick={handleOpenLogoutModal} />
          {!isInstalled ? (
            <NavItem
              item={{ label: "INSTALL APP", icon: "download" }}
              onClick={promptInstall}
            />
          ) : null}
        </div>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div
              className="avatar"
              style={{
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                position: "relative",
                flexShrink: 0,
              }}
            >
              {consultant?.avatar_url || consultant?.avatar ? (
                <img
                  key={consultant.avatar_url || consultant.avatar}
                  src={consultant.avatar_url || consultant.avatar}
                  alt={consultant?.name || "Consultant"}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <User size={18} strokeWidth={2} />
              )}
            </div>
            <div>
              <div className="user-name">{consultant?.name || "Consultant"}</div>
              <Link
                href="/settings?tab=billing"
                className="user-plan"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  textDecoration: "none",
                  marginTop: "2px",
                }}
                title="Manage Subscription & Billing"
              >
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    padding: "1px 6px",
                    borderRadius: "4px",
                    backgroundColor:
                      consultant?.subscription?.plan === "pro"
                        ? "rgba(77, 255, 160, 0.16)"
                        : consultant?.subscription?.plan === "enterprise"
                        ? "rgba(168, 85, 247, 0.16)"
                        : consultant?.subscription?.plan === "starter"
                        ? "rgba(59, 130, 246, 0.16)"
                        : "rgba(255, 255, 255, 0.08)",
                    color:
                      consultant?.subscription?.plan === "pro"
                        ? "#4dffa0"
                        : consultant?.subscription?.plan === "enterprise"
                        ? "#c084fc"
                        : consultant?.subscription?.plan === "starter"
                        ? "#60a5fa"
                        : "#9ca3af",
                    border: `1px solid ${
                      consultant?.subscription?.plan === "pro"
                        ? "rgba(77, 255, 160, 0.3)"
                        : consultant?.subscription?.plan === "enterprise"
                        ? "rgba(168, 85, 247, 0.3)"
                        : consultant?.subscription?.plan === "starter"
                        ? "rgba(59, 130, 246, 0.3)"
                        : "rgba(255, 255, 255, 0.12)"
                    }`,
                  }}
                >
                  {consultant?.subscription?.plan
                    ? `${consultant.subscription.plan} Tier`
                    : "Free Starter"}
                </span>
                <span style={{ fontSize: "11px", color: "rgba(226, 244, 234, 0.8)" }}>• Manage</span>
              </Link>
            </div>
          </div>
        </div>
      </nav>

      <div className="main">
        <div className="topbar">
          <button
            className="menu-btn"
            type="button"
            aria-label="Open navigation"
            aria-expanded={isSidebarOpen}
            onClick={() => setIsSidebarOpen((open) => !open)}
          >
            <Menu size={18} strokeWidth={1.8} />
          </button>
          <div className="topbar-title">{title}</div>
          <div className="spacer" />
          <form className="search-wrap" onSubmit={handleProjectSearch}>
            <Search size={13} strokeWidth={2} />
            <input
              type="text"
              placeholder="Search projects..."
              value={projectSearch}
              onChange={(event) => setProjectSearch(event.target.value)}
            />
          </form>
          <button
            type="button"
            className="tour-nav-btn"
            onClick={() => {
              if (pathname !== "/") {
                router.push("/?tour=true");
              } else {
                window.dispatchEvent(new CustomEvent("floxa:start_tour"));
              }
            }}
            title="Take a tour of FLOXA"
          >
            <Compass size={14} strokeWidth={2} />
            <span>Tour</span>
          </button>
          <ThemeToggle compact />
          <div className="notification-wrap">
            <button
              className="icon-btn"
              type="button"
              aria-label={visibleNotificationCount ? `${visibleNotificationCount} notifications` : "No notifications"}
              aria-expanded={isNotificationOpen}
              onClick={handleNotificationToggle}
              style={{ position: "relative" }}
            >
              <Icon type="bell" size={24} strokeWidth={2} />
              {visibleNotificationCount > 0 ? (
                <span
                  style={{
                    position: "absolute",
                    top: "3px",
                    right: "3px",
                    minWidth: "16px",
                    height: "16px",
                    padding: "0 4px",
                    borderRadius: "999px",
                    background: "#10b981",
                    color: "#02231c",
                    fontSize: "10px",
                    fontWeight: "800",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    lineHeight: 1,
                    boxShadow: "0 0 8px rgba(16, 185, 129, 0.6)",
                    pointerEvents: "none",
                  }}
                >
                  {visibleNotificationCount > 10 ? "10+" : visibleNotificationCount}
                </span>
              ) : null}
            </button>
            {isNotificationOpen ? (
              <div className="notification-dropdown">
                <div className="notification-head">
                  <div className="notification-head-info">
                    <div className="notification-title-row">
                      <span className="notification-title">Notifications</span>
                      {visibleNotificationCount > 0 ? (
                        <span className="notification-pill unread-pill">{visibleNotificationCount} new</span>
                      ) : (
                        <span className="notification-pill caught-up-pill">All caught up</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="notification-mark-all-btn"
                    onClick={handleMarkAllRead}
                    title="Mark all as read"
                  >
                    <CheckCheck size={13} className="notification-check-icon" />
                    <span>Mark all read</span>
                  </button>
                </div>
                <div className="notification-list">
                  {visibleNotificationsLoading ? (
                    <div className="notification-empty">
                      <div className="notification-empty-icon-wrap is-loading">
                        <Bell size={22} />
                      </div>
                      <strong>Loading notifications...</strong>
                      <span>Checking recent project activity.</span>
                    </div>
                  ) : null}
                  {!visibleNotificationsLoading && visibleNotifications.length === 0 ? (
                    <div className="notification-empty">
                      <div className="notification-empty-icon-wrap">
                        <Bell size={22} />
                      </div>
                      <strong>No notifications yet.</strong>
                      <span>Client actions and updates will appear here.</span>
                    </div>
                  ) : null}
                  {!visibleNotificationsLoading && visibleNotifications.slice(0, 5).map((notification) => {
                    const isUnread = !notification.is_read;

                    return (
                      <div
                        className={`notification-item ${isUnread ? "is-unread" : ""}`}
                        key={notification.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleNotificationItemClick(notification)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            handleNotificationItemClick(notification);
                          }
                        }}
                      >
                        <div className="notification-copy">
                          <p>{notification.description || notification.action}</p>
                          <time className="notification-timestamp">
                            {getRelativeTime(notification.created_at)}
                          </time>
                        </div>
                        {isUnread ? (
                          <span className="notification-status-dot" title="Unread" />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                <button className="notification-view-all" type="button" onClick={handleNotificationViewAll}>
                  <span>View all activity</span>
                  <ArrowRight size={14} className="notification-arrow-icon" />
                </button>
              </div>
            ) : null}
          </div>
        </div>
        <div key={pathname} className="page-transition">
          {children}
        </div>
      </div>

      <VideoCallModal currentRole="consultant" project={project} />

      {isLogoutModalOpen ? (
        <div
          className="floxa-logout-overlay"
          onClick={() => {
            if (!isLoggingOut) setIsLogoutModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="floxa-logout-title"
        >
          <div
            className="floxa-logout-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="floxa-logout-icon-wrap" aria-hidden="true">
              <LogOut size={24} strokeWidth={2.2} />
            </div>
            <h3 id="floxa-logout-title" className="floxa-logout-title">
              Log Out
            </h3>
            <p className="floxa-logout-desc">
              Are you sure you want to log out of your FLOXA account?
            </p>
            <div className="floxa-logout-actions">
              <button
                type="button"
                className="floxa-logout-btn-cancel"
                onClick={() => setIsLogoutModalOpen(false)}
                disabled={isLoggingOut}
              >
                Cancel
              </button>
              <button
                type="button"
                className="floxa-logout-btn-confirm"
                onClick={handleConfirmLogout}
                disabled={isLoggingOut}
              >
                {isLoggingOut ? "Logging out..." : "Log Out"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="mobile-tabbar">
        {resolvedMobileTabItems.map((item) => (
          <MobileTabItem key={item.label} item={item} onClick={() => handleNavigation(item.route)} />
        ))}
      </div>
    </>
  );
}
