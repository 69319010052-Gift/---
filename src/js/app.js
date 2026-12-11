import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { 
    getAuth, 
    signInWithEmailAndPassword, 
    createUserWithEmailAndPassword, 
    GoogleAuthProvider,
    signInWithPopup,
    onAuthStateChanged, 
    signOut 
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { 
    getFirestore, 
    collection, 
    addDoc, 
    onSnapshot, 
    doc, 
    updateDoc, 
    query, 
    orderBy, 
    serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// =========================================================================
// 1. ตั้งค่า FIREBASE CONFIGURATION (นำค่าจริงจาก Firebase Console มาวางแทนที่)
// =========================================================================
const firebaseConfig = {
  apiKey: "AIzaSyBBGOWD6Om0abb5UIOieZokEcAfM4cN3Tk",
  authDomain: "db-vels.firebaseapp.com",
  projectId: "db-vels",
  storageBucket: "db-vels.firebasestorage.app",
  messagingSenderId: "351546438469",
  appId: "1:351546438469:web:22679d6798b60d603f042c",
  measurementId: "G-VS1CR3Z6EB"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" }); // บังคับให้เลือกบัญชี Google ทุกครั้ง

const db = getFirestore(app);
const vehiclesCollection = collection(db, "vehicle_logs");

// ตรวจสอบว่ากำลังอยู่หน้า Login หรือไม่ (รองรับทั้ง /login, /login.html และ /pages/login.html)
const currentPath = window.location.pathname.toLowerCase();
const isLoginPage = currentPath.includes("login") || currentPath === "/";

// =========================================================================
// 2. ระบบตรวจสอบสิทธิ์และการเปลี่ยนหน้าอัตโนมัติ (AUTH ROUTE GUARD)
// =========================================================================
onAuthStateChanged(auth, (user) => {
    if (user) {
        // เมื่อล็อกอินสำเร็จ (ทั้ง Google และ Email) ให้พาไปหน้า /index.html ทันที
        if (isLoginPage) {
            window.location.replace("/index.html");
            return;
        }
        // แสดงชื่อหรืออีเมลผู้ใช้บนแถบ Navbar หน้า index.html
        const userEmailDisplay = document.getElementById("userEmailDisplay");
        if (userEmailDisplay) {
            userEmailDisplay.textContent = user.displayName ? `${user.displayName} (${user.email})` : user.email;
        }
        initVehicleDashboard();
    } else {
        // หากยังไม่ล็อกอิน และพยายามเปิดหน้า index.html ให้ส่งกลับไปหน้า Login
        if (!isLoginPage) {
            window.location.replace("/pages/login.html");
        }
    }
});

// =========================================================================
// 3. การทำงานของปุ่ม Google และฟอร์ม Email (login.html)
// =========================================================================
const authForm = document.getElementById("authForm");
const googleLoginBtn = document.getElementById("googleLoginBtn");
const authAlert = document.getElementById("authAlert");

function showAuthError(message) {
    if (!authAlert) return;
    authAlert.textContent = message;
    authAlert.classList.remove("hidden");
}

// 3.1 ล็อกอินด้วย Google
if (googleLoginBtn) {
    googleLoginBtn.addEventListener("click", async () => {
        if (authAlert) authAlert.classList.add("hidden");
        googleLoginBtn.disabled = true;
        const originalHTML = googleLoginBtn.innerHTML;
        googleLoginBtn.innerHTML = `<i class="ph ph-spinner"></i> กำลังเชื่อมต่อบัญชี Google...`;

        try {
            const result = await signInWithPopup(auth, googleProvider);
            if (result.user) {
                // สั่งเปลี่ยนหน้าทันทีที่ล็อกอินสำเร็จ
                window.location.replace("/index.html");
            }
        } catch (error) {
            console.error("Google Sign-In Error:", error.code, error.message);
            let msg = `เกิดข้อผิดพลาด (${error.code})`;
            if (error.code === "auth/unauthorized-domain") {
                msg = "โดเมนนี้ยังไม่ได้รับอนุญาต กรุณาเพิ่มโดเมน Vercel ใน Firebase > Authentication > Settings > Authorized domains";
            } else if (error.code === "auth/popup-closed-by-user") {
                msg = "คุณปิดหน้าต่างเลือกบัญชี Google ก่อนเข้าสู่ระบบเสร็จสิ้น";
            } else if (error.code === "auth/popup-blocked") {
                msg = "เบราว์เซอร์บล็อกหน้าต่าง Pop-up กรุณากดอนุญาต Pop-up ที่แถบ URL ด้านบน";
            } else if (error.code === "auth/operation-not-allowed") {
                msg = "ยังไม่ได้เปิดใช้งาน Google ใน Firebase > Authentication > Sign-in method";
            } else if (error.code === "auth/invalid-api-key") {
                msg = "ค่า firebaseConfig (apiKey) ในไฟล์ src/js/app.js ไม่ถูกต้อง";
            }
            showAuthError(msg);
        } finally {
            googleLoginBtn.disabled = false;
            googleLoginBtn.innerHTML = originalHTML;
        }
    });
}

// 3.2 ล็อกอินและลงทะเบียนด้วย Email / Password
if (authForm) {
    let isRegisterMode = false;
    const authTitle = document.getElementById("authTitle");
    const authSubtitle = document.getElementById("authSubtitle");
    const authSubmitBtn = document.getElementById("authSubmitBtn");
    const switchText = document.getElementById("switchText");
    const toggleAuthModeBtn = document.getElementById("toggleAuthModeBtn");
    const togglePasswordBtn = document.getElementById("togglePassword");
    const passwordInput = document.getElementById("password");

    if (togglePasswordBtn && passwordInput) {
        togglePasswordBtn.addEventListener("click", () => {
            const type = passwordInput.getAttribute("type") === "password" ? "text" : "password";
            passwordInput.setAttribute("type", type);
            togglePasswordBtn.innerHTML = type === "password" ? `<i class="ph ph-eye"></i>` : `<i class="ph ph-eye-slash"></i>`;
        });
    }

    if (toggleAuthModeBtn) {
        toggleAuthModeBtn.addEventListener("click", () => {
            isRegisterMode = !isRegisterMode;
            if (authAlert) authAlert.classList.add("hidden");
            if (isRegisterMode) {
                authTitle.textContent = "ลงทะเบียนบัญชีใหม่";
                authSubtitle.textContent = "สร้างบัญชีด้วยอีเมลเพื่อเข้าใช้งานระบบตรวจสอบยานพาหนะ ATCC";
                authSubmitBtn.innerHTML = `<i class="ph-bold ph-user-plus"></i> สร้างบัญชีและเข้าสู่ระบบ`;
                switchText.textContent = "มีบัญชีผู้ใช้งานอยู่แล้ว?";
                toggleAuthModeBtn.textContent = "เข้าสู่ระบบที่นี่";
            } else {
                authTitle.textContent = "ยินดีต้อนรับกลับมา";
                authSubtitle.textContent = "กรุณาเข้าสู่ระบบเพื่อเข้าใช้งานระบบตรวจสอบยานพาหนะ ATCC";
                authSubmitBtn.innerHTML = `<i class="ph-bold ph-sign-in"></i> เข้าสู่ระบบ`;
                switchText.textContent = "ยังไม่มีบัญชีผู้ใช้งานในระบบ?";
                toggleAuthModeBtn.textContent = "ลงทะเบียนด้วยอีเมล";
            }
        });
    }

    authForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("email").value.trim();
        const password = passwordInput.value;

        if (authAlert) authAlert.classList.add("hidden");
        authSubmitBtn.disabled = true;
        authSubmitBtn.innerHTML = `<i class="ph ph-spinner"></i> กำลังตรวจสอบข้อมูล...`;

        try {
            if (isRegisterMode) {
                await createUserWithEmailAndPassword(auth, email, password);
            } else {
                await signInWithEmailAndPassword(auth, email, password);
            }
            window.location.replace("/index.html");
        } catch (error) {
            console.error("Email Auth Error:", error.code);
            let errorMsg = `เกิดข้อผิดพลาด (${error.code})`;
            if (error.code === "auth/invalid-credential" || error.code === "auth/wrong-password" || error.code === "auth/user-not-found") {
                errorMsg = "อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง";
            } else if (error.code === "auth/email-already-in-use") {
                errorMsg = "อีเมลนี้ถูกลงทะเบียนในระบบแล้ว กรุณากดเข้าสู่ระบบ";
            } else if (error.code === "auth/weak-password") {
                errorMsg = "รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร";
            }
            showAuthError(errorMsg);
        } finally {
            authSubmitBtn.disabled = false;
            authSubmitBtn.innerHTML = isRegisterMode 
                ? `<i class="ph-bold ph-user-plus"></i> สร้างบัญชีและเข้าสู่ระบบ` 
                : `<i class="ph-bold ph-sign-in"></i> เข้าสู่ระบบ`;
        }
    });
}

// =========================================================================
// 4. ระบบออกจากระบบ (LOGOUT)
// =========================================================================
const logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
        if (confirm("ต้องการออกจากระบบใช่หรือไม่?")) {
            await signOut(auth);
            window.location.replace("/pages/login.html");
        }
    });
}

// =========================================================================
// 5. ระบบจัดการยานพาหนะหน้าหลัก (index.html)
// =========================================================================
function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 3500);
}

function formatThaiTime(timestamp) {
    if (!timestamp) return "กำลังบันทึก...";
    const date = timestamp.toDate();
    return date.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) + " น.";
}

function initVehicleDashboard() {
    const vehicleForm = document.getElementById("vehicleForm");
    const submitBtn = document.getElementById("submitBtn");
    const tableBody = document.getElementById("vehicleTableBody");
    const searchInput = document.getElementById("searchInput");
    const mobileMenuBtn = document.getElementById("mobileMenuBtn");
    const navLinks = document.getElementById("navLinks");

    const statInside = document.getElementById("statInside");
    const statTodayIn = document.getElementById("statTodayIn");
    const statVisitor = document.getElementById("statVisitor");

    let allVehiclesData = [];

    if (mobileMenuBtn && navLinks) {
        mobileMenuBtn.addEventListener("click", () => navLinks.classList.toggle("active"));
    }

    if (vehicleForm) {
        vehicleForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<i class="ph ph-spinner"></i> กำลังบันทึกข้อมูล...`;

            const newRecord = {
                plateNumber: document.getElementById("plateNumber").value.trim().toUpperCase(),
                province: document.getElementById("province").value.trim(),
                vehicleType: document.getElementById("vehicleType").value,
                driverRole: document.getElementById("driverRole").value,
                fullName: document.getElementById("fullName").value.trim(),
                phone: document.getElementById("phone").value.trim(),
                purpose: document.getElementById("purpose").value.trim(),
                status: "IN",
                recordedBy: auth.currentUser ? auth.currentUser.email : "unknown",
                checkInTime: serverTimestamp(),
                checkOutTime: null
            };

            try {
                await addDoc(vehiclesCollection, newRecord);
                vehicleForm.reset();
                showToast(`✅ บันทึกทะเบียน ${newRecord.plateNumber} สำเร็จ!`);
            } catch (error) {
                console.error("Error adding document: ", error);
                showToast("❌ เกิดข้อผิดพลาดในการบันทึกข้อมูล");
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = `<i class="ph-bold ph-check-circle"></i> บันทึกข้อมูลรถเข้าพื้นที่`;
            }
        });
    }

    if (tableBody) {
        const q = query(vehiclesCollection, orderBy("checkInTime", "desc"));
        onSnapshot(q, (snapshot) => {
            allVehiclesData = [];
            let insideCount = 0;
            let todayCount = 0;
            let visitorCount = 0;
            const todayStr = new Date().toDateString();

            snapshot.forEach((docSnap) => {
                const data = { id: docSnap.id, ...docSnap.data() };
                allVehiclesData.push(data);

                if (data.status === "IN") insideCount++;
                if (data.checkInTime && data.checkInTime.toDate().toDateString() === todayStr) todayCount++;
                if (data.driverRole.includes("อบรม") || data.driverRole.includes("ติดต่อ")) visitorCount++;
            });

            if (statInside) statInside.textContent = insideCount;
            if (statTodayIn) statTodayIn.textContent = todayCount;
            if (statVisitor) statVisitor.textContent = visitorCount;
            renderTable(allVehiclesData);
        });
    }

    function renderTable(dataList) {
        if (!tableBody) return;
        if (dataList.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding: 32px;">ยังไม่มีรายการบันทึกยานพาหนะในระบบ</td></tr>`;
            return;
        }

        tableBody.innerHTML = dataList.map((item) => {
            const isInside = item.status === "IN";
            return `
                <tr>
                    <td>
                        <div class="plate-badge">
                            ${item.plateNumber}
                            <span class="plate-province">${item.province}</span>
                        </div>
                    </td>
                    <td>
                        <strong>${item.fullName}</strong>
                        <div class="text-muted">${item.vehicleType} • ${item.driverRole}</div>
                    </td>
                    <td>${item.purpose}</td>
                    <td>${formatThaiTime(item.checkInTime)}</td>
                    <td>
                        ${isInside 
                            ? `<span class="status-pill status-in">● อยู่ในพื้นที่</span>` 
                            : `<span class="status-pill status-out">ออกแล้ว (${formatThaiTime(item.checkOutTime)})</span>`
                        }
                    </td>
                    <td>
                        ${isInside 
                            ? `<button class="btn-checkout" onclick="window.handleCheckOut('${item.id}', '${item.plateNumber}')">แจ้งรถออก</button>` 
                            : `<span class="text-muted">-</span>`
                        }
                    </td>
                </tr>
            `;
        }).join("");
    }

    window.handleCheckOut = async (docId, plateNumber) => {
        if (!confirm(`ยืนยันการบันทึกเวลา "ออก" ของรถทะเบียน ${plateNumber} ใช่หรือไม่?`)) return;
        try {
            await updateDoc(doc(db, "vehicle_logs", docId), {
                status: "OUT",
                checkOutTime: serverTimestamp()
            });
            showToast(`🚗 บันทึกเวลาออกทะเบียน ${plateNumber} เรียบร้อย`);
        } catch (error) {
            showToast("❌ ไม่สามารถอัปเดตสถานะได้");
        }
    };

    if (searchInput) {
        searchInput.addEventListener("input", (e) => {
            const keyword = e.target.value.toLowerCase().trim();
            const filtered = allVehiclesData.filter((item) =>
                item.plateNumber.toLowerCase().includes(keyword) ||
                item.fullName.toLowerCase().includes(keyword) ||
                item.purpose.toLowerCase().includes(keyword)
            );
            renderTable(filtered);
        });
    }
}