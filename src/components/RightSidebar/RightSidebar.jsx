import React, { useContext, useEffect, useState } from "react";
import "./RightSidebar.css";
import assets from "../../assets/assets";
import { db, logout } from "../../config/firebase";
import { AppContext } from "../../context/AppContext";
import {
  collection,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { formatLastSeen, isUserOnline } from "../../utils/formatTime";

const RightSidebar = () => {
  const {
    userData,
    chatUser,
    activePartner,
    messagesId,
    setShowRightSidebar,
    setLightboxImage,
    deleteConversation,
    toggleBlockUser,
  } = useContext(AppContext);

  const [mediaMessages, setMediaMessages] = useState([]);

  useEffect(() => {
    if (!messagesId) {
      setMediaMessages([]);
      return;
    }

    const mediaQuery = query(
      collection(db, "messages", messagesId, "items"),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(
      mediaQuery,
      (snapshot) => {
        const images = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((m) => m.image && !m.deleted);
        setMediaMessages(images);
      },
      (error) => console.error(error)
    );

    return () => unsubscribe();
  }, [messagesId]);

  const partner = activePartner;

  if (!chatUser || !partner) {
    return (
      <div className="rs">
        <div className="rs-default">
          <img src={assets.logo_icon} alt="" />
          <p>Select a chat to view details</p>
        </div>
        <button className="rs-logout-btn" onClick={() => logout()}>
          Logout
        </button>
      </div>
    );
  }

  const online = isUserOnline(partner.lastSeen);
  const isBlocked = (userData?.blockedUsers || []).includes(partner.id);

  return (
    <div className="rs">
      <img
        src={assets.arrow_icon}
        alt="Back"
        className="rs-close"
        onClick={() => setShowRightSidebar(false)}
      />

      <div className="rs-profile">
        <img src={partner.avatar || assets.profile_img} alt="" />
        <h3>
          {partner.name || partner.username}
          {online && <img src={assets.green_dot} className="dot" alt="Online" />}
        </h3>
        <span className="rs-last-seen">{formatLastSeen(partner.lastSeen)}</span>
        <p>{partner.bio || "Hey, there! I am using chat app"}</p>
      </div>

      <hr />

      <div className="rs-media">
        <p>Media</p>
        <div>
          {mediaMessages.length > 0 ? (
            mediaMessages.map((msg) => (
              <img
                key={msg.id}
                src={msg.image}
                alt="Shared media"
                onClick={() => setLightboxImage(msg.image)}
              />
            ))
          ) : (
            <p className="no-media">No media shared yet</p>
          )}
        </div>
      </div>

      <div className="rs-actions">
        <button
          type="button"
          className={`rs-secondary-btn ${isBlocked ? "unblock" : "danger"}`}
          onClick={() => toggleBlockUser(partner.id)}
        >
          {isBlocked ? "Unblock User" : "Block User"}
        </button>
        <button
          type="button"
          className="rs-secondary-btn danger"
          onClick={() => deleteConversation(messagesId)}
        >
          Delete Chat
        </button>
        <button
          type="button"
          className="rs-logout-btn"
          onClick={() => logout()}
        >
          Logout
        </button>
      </div>
    </div>
  );
};

export default RightSidebar;
