import { Suspense, lazy, useContext } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AppContext } from "./context/AppContext";
import ImageModal from "./components/ImageModal/ImageModal";
import ErrorBoundary from "./components/ErrorBoundary";

const Login = lazy(() => import("./pages/Login/Login"));
const Chat = lazy(() => import("./pages/Chat/Chat"));
const ProfileUpdate = lazy(() => import("./pages/ProfileUpdate/ProfileUpdate"));

function App() {
  const { userData, loading } = useContext(AppContext);

  if (loading) {
    return <div className="app-loading">Loading...</div>;
  }

  return (
    <ErrorBoundary>
      <ToastContainer />
      <ImageModal />
      <Suspense fallback={<div className="app-loading">Loading...</div>}>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/chat" element={userData ? <Chat /> : <Navigate to="/" replace />} />
          <Route path="/profile" element={userData ? <ProfileUpdate /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to={userData ? "/chat" : "/"} replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default App;