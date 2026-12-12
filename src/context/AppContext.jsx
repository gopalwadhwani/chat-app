import { createContext, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { toast } from "react-toastify";
import { auth, db } from "../config/firebase";
import {
  requestNotificationPermission,
  showBrowserNotification,
} from "../utils/notifications";

export const AppContext = createContext();

const AppContextProvider = (props) => {
  const navigate = useNavigate();

  const [authUser, setAuthUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [chatData, setChatData] = useState([]);
  const [chatUser, setChatUser] = useState(null);
  const [partnerData, setPartnerData] = useState(null);
  const [messagesId, setMessagesId] = useState(null);
  const [showRightSidebar, setShowRightSidebar] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [loading, setLoading] = useState(true);

  const prevUpdatesRef = useRef({});
  const initialChatsLoadedRef = useRef(false);

  // Migrate legacy chats/{uid}.chatData array once if present
  const migrateLegacyChats = useCallback(async (uid) => {
    try {
      const legacyRef = doc(db, "chats", uid);
      const legacySnap = await getDoc(legacyRef);
      const legacyItems = legacySnap.exists() ? legacySnap.data()?.chatData : null;

      if (!Array.isArray(legacyItems) || legacyItems.length === 0) return;

      await Promise.all(
        legacyItems
          .filter((item) => item?.messageId && item?.rId)
          .map((item) =>
            setDoc(
              doc(db, "chats", uid, "conversations", item.messageId),
              {
                messageId: item.messageId,
                rId: item.rId,
                lastMessage: item.lastMessage || "",
                updatedAt: item.updatedAt || Date.now(),
                unreadCount: item.messageSeen === false ? 1 : 0,
                messageSeen: item.messageSeen !== false,
              },
              { merge: true }
            )
          )
      );

      await updateDoc(legacyRef, { chatData: [] }).catch(() => {});
    } catch (error) {
      console.error("Legacy chat migration skipped:", error);
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setAuthUser(user);
        migrateLegacyChats(user.uid);
        requestNotificationPermission();
      } else {
        setAuthUser(null);
        setUserData(null);
        setChatData([]);
        setChatUser(null);
        setPartnerData(null);
        setMessagesId(null);
        setShowRightSidebar(false);
        setLightboxImage(null);
        prevUpdatesRef.current = {};
        initialChatsLoadedRef.current = false;
        setLoading(false);
        navigate("/");
      }
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live current user profile listener
  useEffect(() => {
    if (!authUser?.uid) return;

    let didNavigateFromAuth = false;
    const userRef = doc(db, "users", authUser.uid);

    const unsubscribe = onSnapshot(
      userRef,
      (snap) => {
        const info = snap.exists() ? snap.data() : null;
        setUserData(info);
        setLoading(false);

        if (info && !didNavigateFromAuth) {
          didNavigateFromAuth = true;
          if (info.avatar && info.name) {
            if (window.location.pathname === "/") {
              navigate("/chat");
            }
          } else {
            navigate("/profile");
          }
        }
      },
      (error) => {
        console.error(error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.uid]);

  // Presence heartbeat (updates lastSeen while tab is active)
  useEffect(() => {
    if (!authUser?.uid) return;

    const userRef = doc(db, "users", authUser.uid);
    const ping = () => {
      if (document.visibilityState !== "hidden") {
        updateDoc(userRef, { lastSeen: Date.now() }).catch(() => {});
      }
    };

    ping();
    const intervalId = setInterval(ping, 60 * 1000);
    document.addEventListener("visibilitychange", ping);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [authUser?.uid]);

  // Live conversations list listener
  useEffect(() => {
    if (!userData?.id) return;

    const convQuery = query(
      collection(db, "chats", userData.id, "conversations"),
      orderBy("updatedAt", "desc")
    );

    const unsubscribe = onSnapshot(
      convQuery,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setChatData(items);

        // Notify on new incoming messages while tab is in background
        if (initialChatsLoadedRef.current) {
          for (const item of items) {
            const prevUpdated = prevUpdatesRef.current[item.messageId] || 0;
            if (
              item.updatedAt > prevUpdated &&
              item.lastSenderId &&
              item.lastSenderId !== userData.id &&
              (item.unreadCount || 0) > 0
            ) {
              showBrowserNotification(
                "New message",
                item.lastMessage || "Sent a message"
              );
            }
          }
        } else {
          initialChatsLoadedRef.current = true;
        }

        const nextMap = {};
        for (const item of items) {
          nextMap[item.messageId] = item.updatedAt || 0;
        }
        prevUpdatesRef.current = nextMap;
      },
      (error) => {
        console.error(error);
        toast.error("Failed to sync chats");
      }
    );

    return () => unsubscribe();
  }, [userData?.id]);

  // Update browser tab title with total unread count
  useEffect(() => {
    const totalUnread = chatData.reduce(
      (sum, item) => sum + (item.unreadCount || 0),
      0
    );
    document.title = totalUnread > 0 ? `(${totalUnread}) Chat App` : "Chat App";

    return () => {
      document.title = "Chat App";
    };
  }, [chatData]);

  // Live listener for active chat partner (online status, bio, avatar updates)
  useEffect(() => {
    const partnerId = chatUser?.rId;
    if (!partnerId) {
      setPartnerData(null);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, "users", partnerId),
      (snap) => {
        if (snap.exists()) {
          setPartnerData(snap.data());
        }
      },
      (error) => console.error(error)
    );

    return () => unsubscribe();
  }, [chatUser?.rId]);

  // Close right sidebar on chat switch (mobile)
  useEffect(() => {
    setShowRightSidebar(false);
  }, [messagesId]);

  const updateChatPreview = async (msgId, text, senderId, receiverId) => {
    const now = Date.now();
    const previewText = text.slice(0, 40);

    try {
      await Promise.all([
        setDoc(
          doc(db, "chats", senderId, "conversations", msgId),
          {
            messageId: msgId,
            rId: receiverId,
            lastMessage: previewText,
            lastSenderId: senderId,
            updatedAt: now,
            unreadCount: 0,
            messageSeen: true,
          },
          { merge: true }
        ),
        setDoc(
          doc(db, "chats", receiverId, "conversations", msgId),
          {
            messageId: msgId,
            rId: senderId,
            lastMessage: previewText,
            lastSenderId: senderId,
            updatedAt: now,
            unreadCount: increment(1),
            messageSeen: false,
          },
          { merge: true }
        ),
      ]);
    } catch (error) {
      console.error(error);
    }
  };

  const markChatAsRead = useCallback(
    async (msgId) => {
      if (!userData?.id || !msgId) return;
      try {
        await updateDoc(doc(db, "chats", userData.id, "conversations", msgId), {
          unreadCount: 0,
          messageSeen: true,
        });
      } catch (error) {
        console.error(error);
      }
    },
    [userData?.id]
  );

  const deleteConversation = async (msgId) => {
    if (!userData?.id || !msgId) return;
    try {
      await deleteDoc(doc(db, "chats", userData.id, "conversations", msgId));
      if (messagesId === msgId) {
        setChatUser(null);
        setMessagesId(null);
        setShowRightSidebar(false);
      }
      toast.success("Chat removed");
    } catch (error) {
      console.error(error);
      toast.error("Failed to remove chat");
    }
  };

  const toggleBlockUser = async (targetUid) => {
    if (!userData?.id || !targetUid) return;
    const isBlocked = (userData.blockedUsers || []).includes(targetUid);
    try {
      await updateDoc(doc(db, "users", userData.id), {
        blockedUsers: isBlocked ? arrayRemove(targetUid) : arrayUnion(targetUid),
      });
      toast.success(isBlocked ? "User unblocked" : "User blocked");
    } catch (error) {
      console.error(error);
      toast.error("Could not update block status");
    }
  };

  const activePartner = partnerData || chatUser?.userData || null;

  const value = {
    userData,
    setUserData,
    chatData,
    setChatData,
    chatUser,
    setChatUser,
    activePartner,
    messagesId,
    setMessagesId,
    showRightSidebar,
    setShowRightSidebar,
    lightboxImage,
    setLightboxImage,
    updateChatPreview,
    markChatAsRead,
    deleteConversation,
    toggleBlockUser,
    loading,
  };

  return (
    <AppContext.Provider value={value}>
      {props.children}
    </AppContext.Provider>
  );
};

export default AppContextProvider;
