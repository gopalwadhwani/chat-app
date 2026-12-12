import React, { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./ProfileUpdate.css";
import assets from "../../assets/assets";
import { auth, db } from "../../config/firebase"; 
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { uploadToCloudinary } from "../../config/cloudinary"; // adjust path
import { toast } from "react-toastify";
import { AppContext } from "../../context/AppContext";

const ProfileUpdate = () => {

    const navigate = useNavigate();
    const { setUserData } = useContext(AppContext);

    const [image, setImage] = useState(null);        // newly selected file
    const [previewUrl, setPreviewUrl] = useState("");
    const [prevImage, setPrevImage] = useState("");  // existing avatar URL from Firestore
    const [name, setName] = useState("");
    const [bio, setBio] = useState("");
    const [loading, setLoading] = useState(false);
    const [initializing, setInitializing] = useState(true);
    const [isEditing, setIsEditing] = useState(false); // true if profile was already complete on load

    useEffect(() => {
        if (!image) {
            setPreviewUrl("");
            return;
        }

        const objectUrl = URL.createObjectURL(image);
        setPreviewUrl(objectUrl);

        return () => URL.revokeObjectURL(objectUrl);
    }, [image]);

    useEffect(() => {
        const fetchUserData = async () => {
            const currentUser = auth.currentUser;
            if (!currentUser) {
                setInitializing(false);
                navigate("/");
                return;
            }

            try {
                const userSnap = await getDoc(doc(db, "users", currentUser.uid));
                const profileData = userSnap.data();

                if (profileData) {
                    setName(profileData.name || "");
                    setBio(profileData.bio || "");
                    setPrevImage(profileData.avatar || "");

                    // profile is only "editable-with-back-button" if it was already complete
                    if (profileData.avatar && profileData.name) {
                        setIsEditing(true);
                    }
                }
            } catch (error) {
                console.error(error);
            } finally {
                setInitializing(false);
            }
        };

        fetchUserData();
    }, [navigate]);

    const handleSubmit = async (e) => {
        e.preventDefault();

        const currentUser = auth.currentUser;
        if (!currentUser) {
            toast.error("Please log in again");
            navigate("/");
            return;
        }

        const trimmedName = name.trim();
        const trimmedBio = bio.trim();

        if (!trimmedName || !trimmedBio) {
            toast.error("Name and bio cannot be empty");
            return;
        }

        // Require either a newly selected image OR an existing avatar already set
        if (!image && !prevImage) {
            toast.error("Please select profile image");
            return;
        }

        setLoading(true);

        try {
            const uid = currentUser.uid;
            let avatarUrl = prevImage;

            if (image) {
                avatarUrl = await uploadToCloudinary(image);
            }

            await updateDoc(doc(db, "users", uid), {
                name: trimmedName,
                bio: trimmedBio,
                avatar: avatarUrl,
            });

            setUserData((prev) =>
                prev
                    ? { ...prev, name: trimmedName, bio: trimmedBio, avatar: avatarUrl }
                    : prev
            );

            navigate("/chat");
        } catch (error) {
            console.error(error);
            toast.error("Failed to update profile");
        } finally {
            setLoading(false);
        }
    };

    if (initializing) {
        return <div className="profile">Loading...</div>;
    }

    return (
        <div className='profile'>
            <div className="profile-container">
                <form onSubmit={handleSubmit}>
                    {isEditing && (
                        <img
                            src={assets.arrow_icon}
                            alt=""
                            className="profile-back"
                            onClick={() => navigate("/chat")}
                        />
                    )}

                    <h3>Profile Details</h3>

                    <label htmlFor="avatar">
                        <input
                            onChange={(e) => setImage(e.target.files?.[0] || null)}
                            type="file"
                            id="avatar"
                            accept="image/*"
                            hidden
                        />

                        <img
                            src={previewUrl || prevImage || assets.avatar_icon}
                            alt=""
                        />
                        upload profile image
                    </label>

                    <input
                        type="text"
                        placeholder="Your name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                    />

                    <textarea
                        placeholder="Write profile bio"
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        required
                    ></textarea>

                    <button type="submit" disabled={loading}>
                        {loading ? "Saving..." : "Save"}
                    </button>
                </form>

                <img
                    className='profile-pic'
                    src={previewUrl || prevImage || assets.logo_icon}
                    alt=""
                />
            </div>
        </div>
    )
}

export default ProfileUpdate;