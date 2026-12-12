import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./LeftSidebar.css";
import assets from "../../assets/assets";
import { AppContext } from "../../context/AppContext";
import { db, logout } from "../../config/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { toast } from "react-toastify";
import { isUserOnline } from "../../utils/formatTime";

const LeftSidebar = () => {
  const navigate = useNavigate();
  const {
    userData,
    chatData,
    chatUser,
    setChatUser,
    setMessagesId,
    markChatAsRead,
  } = useContext(AppContext);

  const [showMenu, setShowMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [chatUsers, setChatUsers] = useState([]);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!showMenu) return;
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowMenu(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [showMenu]);

  const trimmedSearch = search.trim().toLowerCase();
  const isSearching = trimmedSearch.length > 0;

  // Debounced prefix search on usernames
  useEffect(() => {
    if (!trimmedSearch) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const q = query(
          collection(db, "users"),
          orderBy("username"),
          where("username", ">=", trimmedSearch),
          where("username", "<=", `${trimmedSearch}\uf8ff`),
          limit(10)
        );
        const querySnap = await getDocs(q);
        const results = querySnap.docs
          .map((d) => d.data())
          .filter((u) => u.id !== userData?.id);
        setSearchResults(results);
      } catch (error) {
        console.error(error);
        toast.error("Search failed");
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [trimmedSearch, userData?.id]);

  // Build conversation list with partner profile info
  useEffect(() => {
    let active = true;

    const buildChatUsers = async () => {
      const results = await Promise.all(
        chatData.map(async (chat) => {
          const userSnap = await getDoc(doc(db, "users", chat.rId));
          return userSnap.exists() ? { ...chat, userData: userSnap.data() } : null;
        })
      );

      if (!active) return;
      const temp = results.filter(Boolean);
      temp.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      setChatUsers(temp);
    };

    if (chatData?.length > 0) {
      buildChatUsers();
    } else {
      setChatUsers([]);
    }

    return () => {
      active = false;
    };
  }, [chatData]);

  // Filter existing chats locally when searching
  const filteredExistingChats = useMemo(() => {
    if (!trimmedSearch) return chatUsers;
    return chatUsers.filter((item) => {
      const uname = (item.userData?.username || "").toLowerCase();
      const name = (item.userData?.name || "").toLowerCase();
      return uname.includes(trimmedSearch) || name.includes(trimmedSearch);
    });
  }, [chatUsers, trimmedSearch]);

  // Exclude users already in filtered existing chats from "Global Users" section
  const newUserResults = useMemo(() => {
    const existingIds = new Set(chatUsers.map((c) => c.rId));
    return searchResults.filter((u) => !existingIds.has(u.id));
  }, [searchResults, chatUsers]);

  // Open an existing conversation
  const setChat = async (item) => {
    setMessagesId(item.messageId);
    setChatUser(item);
    navigate("/chat");

    if ((item.unreadCount || 0) > 0 || item.messageSeen === false) {
      await markChatAsRead(item.messageId);
    }
  };

  // Start (or open existing) chat with a searched user
  const addChat = async (targetUser) => {
    if (!userData?.id) return;

    try {
      const alreadyExists = chatData.find((c) => c.rId === targetUser.id);
      if (alreadyExists) {
        await setChat({ ...alreadyExists, userData: targetUser });
        setSearch("");
        return;
      }

      const newMessageRef = doc(collection(db, "messages"));
      const now = Date.now();

      await setDoc(newMessageRef, {
        createdAt: serverTimestamp(),
        users: [userData.id, targetUser.id],
        typing: {},
      });

      const senderConv = {
        messageId: newMessageRef.id,
        lastMessage: "",
        lastSenderId: "",
        rId: targetUser.id,
        updatedAt: now,
        unreadCount: 0,
        messageSeen: true,
      };

      const receiverConv = {
        messageId: newMessageRef.id,
        lastMessage: "",
        lastSenderId: "",
        rId: userData.id,
        updatedAt: now,
        unreadCount: 0,
        messageSeen: true,
      };

      await Promise.all([
        setDoc(doc(db, "chats", targetUser.id, "conversations", newMessageRef.id), receiverConv),
        setDoc(doc(db, "chats", userData.id, "conversations", newMessageRef.id), senderConv),
      ]);

      setMessagesId(newMessageRef.id);
      setChatUser({ ...senderConv, userData: targetUser });
      setSearch("");
    } catch (error) {
      console.error(error);
      toast.error("Could not start chat");
    }
  };

  const renderChatRow = (item) => {
    const unread = item.unreadCount || (!item.messageSeen ? 1 : 0);
    const online = isUserOnline(item.userData?.lastSeen);
    const prefix = item.lastSenderId === userData?.id && item.lastMessage ? "You: " : "";

    return (
      <div
        key={item.messageId}
        className={`user ${chatUser?.userData?.id === item.userData.id ? "active" : ""}`}
        onClick={() => setChat(item)}
      >
        <div className="avatar-wrap">
          <img
            src={item.userData.avatar || assets.avatar_icon}
            alt=""
            className="profile-img"
          />
          {online && <span className="online-dot" title="Online"></span>}
        </div>
        <div className="user-info">
          <p>{item.userData.name || item.userData.username}</p>
          <span>{item.lastMessage ? `${prefix}${item.lastMessage}` : "Say hi 👋"}</span>
        </div>
        {unread > 0 && item.rId !== userData?.id && (
          <span className="unread-badge">{unread > 99 ? "99+" : unread}</span>
        )}
      </div>
    );
  };

  return (
    <div className="left-sidebar">
      <div className="sidebar-top">
        <div className="logo-row">
          <img src={assets.logo} alt="Logo" className="logo" />

          <div className="menu" ref={menuRef}>
            <img
              src={assets.menu_icon}
              alt="Menu"
              className="menu-icon"
              onClick={() => setShowMenu(!showMenu)}
            />

            {showMenu && (
              <div className="sub-menu">
                <p onClick={() => { setShowMenu(false); navigate("/profile"); }}>
                  Edit Profile
                </p>
                <hr />
                <p onClick={() => { setShowMenu(false); logout(); }}>
                  Logout
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="search-box">
          <img
            src={assets.search_icon}
            alt="Search"
            className="search-icon"
          />

          <input
            type="text"
            placeholder="Search chats or users..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          {search && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearch("")}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className="users-list">
        {isSearching ? (
          <>
            {filteredExistingChats.length > 0 && (
              <>
                <p className="search-section-label">Your Chats</p>
                {filteredExistingChats.map(renderChatRow)}
              </>
            )}

            <p className="search-section-label">People</p>
            {searching ? (
              <p className="no-result">Searching...</p>
            ) : newUserResults.length > 0 ? (
              newUserResults.map((user) => (
                <div
                  key={user.id}
                  className="user"
                  onClick={() => addChat(user)}
                >
                  <div className="avatar-wrap">
                    <img
                      src={user.avatar || assets.avatar_icon}
                      alt=""
                      className="profile-img"
                    />
                    {isUserOnline(user.lastSeen) && (
                      <span className="online-dot" title="Online"></span>
                    )}
                  </div>
                  <div className="user-info">
                    <p>{user.name || user.username}</p>
                    <span>@{user.username} · Click to start chat</span>
                  </div>
                </div>
              ))
            ) : (
              filteredExistingChats.length === 0 && (
                <p className="no-result">No users found</p>
              )
            )}
          </>
        ) : chatUsers.length > 0 ? (
          chatUsers.map(renderChatRow)
        ) : (
          <p className="no-result">Search a username above to start chatting</p>
        )}
      </div>
    </div>
  );
};

export default LeftSidebar;
