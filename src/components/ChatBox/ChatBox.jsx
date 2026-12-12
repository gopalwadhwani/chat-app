import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import "./ChatBox.css";
import assets from "../../assets/assets";
import { AppContext } from "../../context/AppContext";
import { db } from "../../config/firebase";
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { uploadToCloudinary } from "../../config/cloudinary";
import { toast } from "react-toastify";
import {
  formatLastSeen,
  formatTime,
  getDateKey,
  getDateLabel,
  isUserOnline,
  toDate,
} from "../../utils/formatTime";

const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const PAGE_SIZE = 50;

const getMsgTime = (msg) => msg?.createdAt || msg?.clientCreatedAt;

const ChatBox = () => {
  const {
    userData,
    chatData,
    chatUser,
    activePartner,
    setChatUser,
    messagesId,
    setMessagesId,
    updateChatPreview,
    markChatAsRead,
    setShowRightSidebar,
    setLightboxImage,
  } = useContext(AppContext);

  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [legacyMessages, setLegacyMessages] = useState([]);
  const [msgLimit, setMsgLimit] = useState(PAGE_SIZE);
  const [hasMore, setHasMore] = useState(false);
  const [sending, setSending] = useState(false);

  const [typingState, setTypingState] = useState({});
  const [readBy, setReadBy] = useState({});
  const [nowTick, setNowTick] = useState(Date.now());

  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [pendingImage, setPendingImage] = useState(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState("");
  const [activeReactionMsgId, setActiveReactionMsgId] = useState(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const scrollEnd = useRef(null);
  const lastLatestIdRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const typingTimeoutRef = useRef(null);

  const partner = activePartner;
  const partnerId = partner?.id || chatUser?.rId;
  const isBlockedByMe = (userData?.blockedUsers || []).includes(partnerId);
  const isBlockedByPartner = (partner?.blockedUsers || []).includes(userData?.id);
  const isBlocked = isBlockedByMe || isBlockedByPartner;

  // Reset UI states when switching conversations
  useEffect(() => {
    setMsgLimit(PAGE_SIZE);
    setReplyTo(null);
    setEditingMsg(null);
    setPendingImage(null);
    setActiveReactionMsgId(null);
    setSearchOpen(false);
    setSearchQuery("");
    lastLatestIdRef.current = null;
  }, [messagesId]);

  // Manage preview blob URL for staged image attachment
  useEffect(() => {
    if (!pendingImage) {
      setPendingPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(pendingImage);
    setPendingPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingImage]);

  // Listen to root conversation metadata (typing, readBy, legacy messages array)
  useEffect(() => {
    if (!messagesId) {
      setTypingState({});
      setReadBy({});
      setLegacyMessages([]);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, "messages", messagesId),
      (docSnap) => {
        if (!docSnap.exists()) return;
        const data = docSnap.data();
        setTypingState(data?.typing || {});
        setReadBy(data?.readBy || {});
        setLegacyMessages(Array.isArray(data?.messages) ? data.messages : []);
      },
      (error) => console.error(error)
    );

    return () => unsubscribe();
  }, [messagesId]);

  // Refresh clock briefly when partner is typing so indicator expires cleanly
  useEffect(() => {
    const partnerTypingAt = typingState?.[partnerId] || 0;
    if (!partnerTypingAt) return;
    setNowTick(Date.now());
    const id = setInterval(() => setNowTick(Date.now()), 2000);
    return () => clearInterval(id);
  }, [typingState, partnerId]);

  const isPartnerTyping =
    !isBlocked &&
    Boolean(typingState?.[partnerId]) &&
    nowTick - typingState[partnerId] < 4500;

  // Listen to real-time subcollection messages (latest msgLimit)
  useEffect(() => {
    if (!messagesId) {
      setMessages([]);
      setHasMore(false);
      return;
    }

    const itemsQuery = query(
      collection(db, "messages", messagesId, "items"),
      orderBy("createdAt", "desc"),
      limit(msgLimit)
    );

    const unsubscribe = onSnapshot(
      itemsQuery,
      (snapshot) => {
        setHasMore(snapshot.docs.length >= msgLimit);
        const docs = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .reverse();
        setMessages(docs);
      },
      (error) => {
        console.error(error);
        toast.error("Failed to load messages");
      }
    );

    return () => unsubscribe();
  }, [messagesId, msgLimit]);

  // Merge optional legacy array items + subcollection items
  const allMessages = useMemo(() => {
    const normalizedLegacy = legacyMessages.map((m, idx) => ({
      ...m,
      id: `legacy-${idx}`,
      isLegacy: true,
    }));
    return [...normalizedLegacy, ...messages];
  }, [legacyMessages, messages]);

  // Auto-scroll only when the latest message changes (not when loading older pages)
  useEffect(() => {
    const latestId = allMessages[allMessages.length - 1]?.id || null;
    if (latestId && latestId !== lastLatestIdRef.current) {
      lastLatestIdRef.current = latestId;
      scrollEnd.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [allMessages]);

  // Auto-mark conversation as read when open and visible
  useEffect(() => {
    if (!messagesId || !userData?.id) return;

    const markReadIfVisible = () => {
      if (document.visibilityState === "hidden") return;

      const conv = chatData.find((c) => c.messageId === messagesId);
      if (conv && ((conv.unreadCount || 0) > 0 || conv.messageSeen === false)) {
        markChatAsRead(messagesId);
      }

      const lastPartnerMsg = [...allMessages]
        .reverse()
        .find((m) => m.sId && m.sId !== userData.id);
      const lastPartnerMs = toDate(getMsgTime(lastPartnerMsg))?.getTime() || 0;
      const myLastRead = readBy?.[userData.id] || 0;

      if (lastPartnerMs > myLastRead) {
        updateDoc(doc(db, "messages", messagesId), {
          [`readBy.${userData.id}`]: Date.now(),
        }).catch(() => {});
      }
    };

    markReadIfVisible();
    window.addEventListener("focus", markReadIfVisible);
    document.addEventListener("visibilitychange", markReadIfVisible);

    return () => {
      window.removeEventListener("focus", markReadIfVisible);
      document.removeEventListener("visibilitychange", markReadIfVisible);
    };
  }, [messagesId, userData?.id, chatData, allMessages, readBy, markChatAsRead]);

  // Clear typing status on unmount / conversation switch
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (messagesId && userData?.id) {
        updateDoc(doc(db, "messages", messagesId), {
          [`typing.${userData.id}`]: 0,
        }).catch(() => {});
      }
    };
  }, [messagesId, userData?.id]);

  const clearTyping = () => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    lastTypingSentRef.current = 0;
    if (messagesId && userData?.id) {
      updateDoc(doc(db, "messages", messagesId), {
        [`typing.${userData.id}`]: 0,
      }).catch(() => {});
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInput(val);

    if (!messagesId || !userData?.id || isBlocked || editingMsg) return;

    const now = Date.now();
    if (val.trim() && now - lastTypingSentRef.current > 2000) {
      lastTypingSentRef.current = now;
      updateDoc(doc(db, "messages", messagesId), {
        [`typing.${userData.id}`]: now,
      }).catch(() => {});
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      updateDoc(doc(db, "messages", messagesId), {
        [`typing.${userData.id}`]: 0,
      }).catch(() => {});
    }, 3000);
  };

  const handleSelectImage = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || isBlocked) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be smaller than 5 MB");
      return;
    }
    setPendingImage(file);
  };

  const sendMessage = async () => {
    const trimmed = input.trim();
    if (!messagesId || sending || isBlocked) return;

    // Handle editing existing message
    if (editingMsg) {
      if (!trimmed) return;
      setSending(true);
      try {
        await updateDoc(
          doc(db, "messages", messagesId, "items", editingMsg.id),
          {
            text: trimmed,
            editedAt: Date.now(),
          }
        );
        setEditingMsg(null);
        setInput("");
      } catch (error) {
        console.error(error);
        toast.error("Failed to edit message");
      } finally {
        setSending(false);
      }
      return;
    }

    if (!trimmed && !pendingImage) return;

    const fileToUpload = pendingImage;
    const replySnapshot = replyTo;

    setSending(true);
    setInput("");
    setPendingImage(null);
    setReplyTo(null);
    clearTyping();

    try {
      let imageUrl = "";
      if (fileToUpload) {
        imageUrl = await uploadToCloudinary(fileToUpload);
      }

      await addDoc(collection(db, "messages", messagesId, "items"), {
        sId: userData.id,
        text: trimmed,
        image: imageUrl,
        createdAt: serverTimestamp(),
        clientCreatedAt: Date.now(),
        replyTo: replySnapshot || null,
        reactions: {},
        deleted: false,
      });

      const previewLabel = imageUrl
        ? trimmed
          ? `📷 ${trimmed}`
          : "📷 Photo"
        : trimmed;
      await updateChatPreview(messagesId, previewLabel, userData.id, partnerId);
    } catch (error) {
      console.error(error);
      setInput(trimmed);
      if (fileToUpload) setPendingImage(fileToUpload);
      if (replySnapshot) setReplyTo(replySnapshot);
      toast.error(fileToUpload ? "Failed to send image" : "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const toggleReaction = async (msg, emoji) => {
    if (!messagesId || msg.isLegacy || msg.deleted || !userData?.id) return;
    const currentReaction = msg.reactions?.[userData.id];
    const nextValue = currentReaction === emoji ? "" : emoji;

    setActiveReactionMsgId(null);
    try {
      await updateDoc(doc(db, "messages", messagesId, "items", msg.id), {
        [`reactions.${userData.id}`]: nextValue,
      });
    } catch (error) {
      console.error(error);
    }
  };

  const deleteMessage = async (msg) => {
    if (!messagesId || msg.isLegacy || msg.sId !== userData?.id) return;
    try {
      await updateDoc(doc(db, "messages", messagesId, "items", msg.id), {
        deleted: true,
        text: "",
        image: "",
        reactions: {},
      });
    } catch (error) {
      console.error(error);
      toast.error("Failed to delete message");
    }
  };

  const startReply = (msg) => {
    if (msg.deleted) return;
    const senderName =
      msg.sId === userData?.id
        ? "You"
        : partner?.name || partner?.username || "User";
    setEditingMsg(null);
    setReplyTo({
      id: msg.id,
      sId: msg.sId,
      senderName,
      text: msg.text || "",
      image: msg.image || "",
    });
  };

  const startEdit = (msg) => {
    if (msg.isLegacy || msg.deleted || msg.sId !== userData?.id || !msg.text) return;
    setReplyTo(null);
    setEditingMsg({ id: msg.id, text: msg.text });
    setInput(msg.text);
  };

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allMessages;
    return allMessages.filter(
      (m) => !m.deleted && (m.text || "").toLowerCase().includes(q)
    );
  }, [allMessages, searchQuery]);

  const lastOwnMsgId = useMemo(() => {
    const found = [...visibleMessages]
      .reverse()
      .find((m) => m.sId === userData?.id && !m.deleted);
    return found?.id || null;
  }, [visibleMessages, userData?.id]);

  const goBack = () => {
    setChatUser(null);
    setMessagesId(null);
  };

  if (!chatUser || !partner) {
    return (
      <div className="chat-welcome">
        <img src={assets.logo_icon} alt="" />
        <p>Select a chat to start messaging</p>
      </div>
    );
  }

  const online = isUserOnline(partner.lastSeen);
  const partnerReadAt = readBy?.[partnerId] || 0;

  return (
    <div className="chat-box">
      <div className="chat-user">
        <img
          src={assets.arrow_icon}
          alt="Back"
          className="back-icon"
          onClick={goBack}
        />
        <div
          className="chat-user-info"
          onClick={() => setShowRightSidebar(true)}
        >
          <img src={partner.avatar || assets.profile_img} alt="" />
          <div className="chat-user-meta">
            <p>
              {partner.name || partner.username}
              {online && <img className="dot" src={assets.green_dot} alt="Online" />}
            </p>
            <span className={`chat-status ${isPartnerTyping ? "typing" : ""}`}>
              {isPartnerTyping ? "typing..." : formatLastSeen(partner.lastSeen)}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="header-icon-btn"
          onClick={() => {
            setSearchOpen((prev) => !prev);
            setSearchQuery("");
          }}
          title="Search messages"
          aria-label="Search messages"
        >
          <img src={assets.search_icon} alt="" />
        </button>
        <img
          src={assets.help_icon}
          className="help"
          alt="Profile details"
          onClick={() => setShowRightSidebar(true)}
        />
      </div>

      {searchOpen && (
        <div className="chat-search-bar">
          <input
            type="text"
            placeholder="Search in conversation..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setSearchOpen(false);
                setSearchQuery("");
              }
            }}
            autoFocus
          />
          {searchQuery && (
            <span className="chat-search-count">
              {visibleMessages.length} found
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery("");
            }}
          >
            Close
          </button>
        </div>
      )}

      <div className="chat-msg" onClick={() => setActiveReactionMsgId(null)}>
        {hasMore && !searchQuery && (
          <button
            type="button"
            className="load-older-btn"
            onClick={() => setMsgLimit((prev) => prev + PAGE_SIZE)}
          >
            Load older messages
          </button>
        )}

        {visibleMessages.map((msg, index) => {
          const prev = visibleMessages[index - 1];
          const next = visibleMessages[index + 1];
          const currentTime = getMsgTime(msg);
          const prevTime = getMsgTime(prev);
          const nextTime = getMsgTime(next);

          const showDateDivider =
            !prev || getDateKey(currentTime) !== getDateKey(prevTime);
          const nextHasDivider =
            next && getDateKey(nextTime) !== getDateKey(currentTime);

          const currentMs = toDate(currentTime)?.getTime() || 0;
          const nextMs = toDate(nextTime)?.getTime() || 0;
          const groupedWithNext =
            Boolean(next) &&
            !nextHasDivider &&
            next.sId === msg.sId &&
            Math.abs(nextMs - currentMs) < 2 * 60 * 1000;

          const isOwn = msg.sId === userData?.id;

          // Aggregate reaction counts { "👍": 2 }
          const reactionCounts = Object.values(msg.reactions || {}).reduce(
            (acc, emoji) => {
              if (emoji) acc[emoji] = (acc[emoji] || 0) + 1;
              return acc;
            },
            {}
          );
          const hasReactions = Object.keys(reactionCounts).length > 0;
          const isSeenByPartner = isOwn && partnerReadAt >= currentMs && currentMs > 0;

          return (
            <React.Fragment key={msg.id || index}>
              {showDateDivider && getDateLabel(currentTime) && (
                <div className="date-divider">
                  <span>{getDateLabel(currentTime)}</span>
                </div>
              )}

              <div
                className={`${isOwn ? "s-msg" : "r-msg"} ${
                  groupedWithNext ? "grouped" : ""
                }`}
              >
                <div className="msg-body">
                  {!msg.deleted && !msg.isLegacy && (
                    <div
                      className="msg-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setActiveReactionMsgId((prevId) =>
                            prevId === msg.id ? null : msg.id
                          )
                        }
                        title="React"
                      >
                        ☺
                      </button>
                      <button
                        type="button"
                        onClick={() => startReply(msg)}
                        title="Reply"
                      >
                        ↩
                      </button>
                      {isOwn && msg.text && (
                        <button
                          type="button"
                          onClick={() => startEdit(msg)}
                          title="Edit"
                        >
                          ✎
                        </button>
                      )}
                      {isOwn && (
                        <button
                          type="button"
                          onClick={() => deleteMessage(msg)}
                          title="Delete"
                        >
                          🗑
                        </button>
                      )}

                      {activeReactionMsgId === msg.id && (
                        <div className="reaction-picker">
                          {REACTION_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              className={
                                msg.reactions?.[userData?.id] === emoji
                                  ? "picked"
                                  : ""
                              }
                              onClick={() => toggleReaction(msg, emoji)}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className={`msg-bubble ${msg.deleted ? "deleted" : ""}`}>
                    {msg.deleted ? (
                      <p className="msg deleted-text">This message was deleted</p>
                    ) : (
                      <>
                        {msg.replyTo && (
                          <div className="reply-quote">
                            <strong>{msg.replyTo.senderName}</strong>
                            <span>
                              {msg.replyTo.text ||
                                (msg.replyTo.image ? "📷 Photo" : "")}
                            </span>
                          </div>
                        )}
                        {msg.image && (
                          <img
                            className="msg-img"
                            src={msg.image}
                            alt="Attachment"
                            onClick={() => setLightboxImage(msg.image)}
                          />
                        )}
                        {msg.text && <p className="msg">{msg.text}</p>}
                        {msg.editedAt && (
                          <span className="edited-tag">edited</span>
                        )}
                      </>
                    )}

                    {hasReactions && (
                      <div className="msg-reactions">
                        {Object.entries(reactionCounts).map(([emoji, count]) => (
                          <span
                            key={emoji}
                            className={`reaction-pill ${
                              msg.reactions?.[userData?.id] === emoji ? "mine" : ""
                            }`}
                            onClick={() => toggleReaction(msg, emoji)}
                          >
                            {emoji} {count > 1 ? count : ""}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {!groupedWithNext ? (
                  <div className="msg-meta">
                    <img
                      src={
                        isOwn
                          ? userData?.avatar || assets.profile_img
                          : partner.avatar || assets.profile_img
                      }
                      alt=""
                    />
                    <p>{formatTime(currentTime)}</p>
                    {msg.id === lastOwnMsgId && (
                      <span className={`read-receipt ${isSeenByPartner ? "seen" : ""}`}>
                        {isSeenByPartner ? "✓✓" : "✓"}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="msg-meta-spacer" />
                )}
              </div>
            </React.Fragment>
          );
        })}

        <div ref={scrollEnd}></div>
      </div>

      {(replyTo || editingMsg || pendingPreviewUrl) && (
        <div className="compose-banner">
          {pendingPreviewUrl && (
            <div className="staged-image-wrap">
              <img src={pendingPreviewUrl} alt="Staged" />
              <span>Ready to send with caption</span>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                aria-label="Remove image"
              >
                ×
              </button>
            </div>
          )}

          {replyTo && (
            <div className="banner-row">
              <div>
                <strong>Replying to {replyTo.senderName}</strong>
                <span>{replyTo.text || (replyTo.image ? "📷 Photo" : "")}</span>
              </div>
              <button type="button" onClick={() => setReplyTo(null)}>
                ×
              </button>
            </div>
          )}

          {editingMsg && (
            <div className="banner-row">
              <div>
                <strong>Editing message</strong>
                <span>{editingMsg.text}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingMsg(null);
                  setInput("");
                }}
              >
                ×
              </button>
            </div>
          )}
        </div>
      )}

      {isBlocked ? (
        <div className="blocked-banner">
          {isBlockedByMe
            ? "You blocked this user. Unblock them from the info panel to send messages."
            : "You cannot send messages to this user."}
        </div>
      ) : (
        <div className="chat-input">
          <input
            type="text"
            placeholder={
              editingMsg
                ? "Edit your message..."
                : pendingImage
                  ? "Add a caption (optional)..."
                  : "Send a message"
            }
            value={input}
            onChange={handleInputChange}
            onKeyDown={(e) => {
              if (e.key === "Enter") sendMessage();
              if (e.key === "Escape") {
                setReplyTo(null);
                setPendingImage(null);
                if (editingMsg) {
                  setEditingMsg(null);
                  setInput("");
                }
              }
            }}
            disabled={sending}
          />
          {!editingMsg && (
            <>
              <input
                type="file"
                id="image"
                accept="image/png, image/jpeg, image/webp, image/gif"
                hidden
                onChange={handleSelectImage}
                disabled={sending}
              />
              <label htmlFor="image" title="Attach image">
                <img src={assets.gallery_icon} alt="Attach" />
              </label>
            </>
          )}
          <button
            type="button"
            className="send-btn"
            onClick={sendMessage}
            disabled={sending}
            aria-label="Send message"
          >
            {sending ? (
              <span className="send-spinner" />
            ) : (
              <img src={assets.send_button} alt="Send" />
            )}
          </button>
        </div>
      )}
    </div>
  );
};

export default ChatBox;
