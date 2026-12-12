import { initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, getFirestore, runTransaction, updateDoc } from "firebase/firestore";
import { toast } from "react-toastify";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDKt9I3Qo0We3NcnDRpUTni11jUldOgDj0",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "chat-app-ab666.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "chat-app-ab666",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "chat-app-ab666.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "704067116575",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:704067116575:web:7260a8ad7f1bb2b4873f2a"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const formatAuthError = (error) => {
  if (error?.message === "username-taken") {
    return "Username is already taken";
  }
  if (typeof error?.code === "string" && error.code.includes("/")) {
    return error.code.split("/")[1].split("-").join(" ");
  }
  return error?.message || "Something went wrong";
};

const signup = async (username, email, password) => {
  const cleanUsername = username.trim().toLowerCase();
  if (cleanUsername.length < 3 || /\s/.test(cleanUsername)) {
    toast.error("Username must be at least 3 characters with no spaces");
    return false;
  }

  let createdUser = null;

  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    createdUser = userCredential.user;

    await runTransaction(db, async (tx) => {
      const usernameRef = doc(db, "usernames", cleanUsername);
      const usernameSnap = await tx.get(usernameRef);

      if (usernameSnap.exists()) {
        throw new Error("username-taken");
      }

      tx.set(usernameRef, {
        uid: createdUser.uid,
        createdAt: Date.now(),
      });

      tx.set(doc(db, "users", createdUser.uid), {
        id: createdUser.uid,
        username: cleanUsername,
        email: email.trim(),
        name: "",
        avatar: "",
        bio: "Hey there! I am using chat app",
        blockedUsers: [],
        lastSeen: Date.now(),
      });
    });

    return true;
  } catch (error) {
    if (createdUser) {
      await deleteUser(createdUser).catch(() => {});
    }
    console.error(error);
    toast.error(formatAuthError(error));
    return false;
  }
};

const login = async (email, password) => {
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password);
    return true;
  } catch (error) {
    console.error(error);
    toast.error(formatAuthError(error));
    return false;
  }
};

const resetPassword = async (email) => {
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    toast.error("Please enter your email first");
    return false;
  }

  try {
    await sendPasswordResetEmail(auth, trimmedEmail);
    toast.success("Password reset link sent to your email");
    return true;
  } catch (error) {
    console.error(error);
    toast.error(formatAuthError(error));
    return false;
  }
};

const logout = async () => {
  try {
    if (auth.currentUser) {
      await updateDoc(doc(db, "users", auth.currentUser.uid), {
        lastSeen: Date.now() - 5 * 60 * 1000,
      }).catch(() => {});
    }
    await signOut(auth);
  } catch (error) {
    console.error(error);
    toast.error(formatAuthError(error));
  }
};

export { signup, login, resetPassword, logout, auth, db };