// นำเข้า Firebase SDK เวอร์ชันล่าสุดจาก CDN (รองรับ Static Hosting บน Vercel 100%)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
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
// 1. ตั้งค่า FIREBASE CONFIGURATION (นำค่าจาก Firebase Console มาวางแทนที่ตรงนี้)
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

// เริ่มต้นการทำงานของ Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const vehiclesCollection = collection(db, "vehicle_logs");

// =========================================================================
// 2. DOM Elements & UI Helpers
// =========================================================================
const vehicleForm = document.getElementById("vehicleForm");
const submitBtn = document.getElementById("submitBtn");
const tableBody = document.getElementById("vehicleTableBody");
const searchInput = document.getElementById("searchInput");
const mobileMenuBtn = document.getElementById("mobileMenuBtn");
const navLinks = document.getElementById("navLinks");

// ตัวเลขสถิติ
const statInside = document.getElementById("statInside");
const statTodayIn = document.getElementById("statTodayIn");
const statVisitor = document.getElementById("statVisitor");

let allVehiclesData = []; // เก็บข้อมูลไว้สำหรับค้นหา

// เปิด-ปิด เมนูบนมือถือ
if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener("click", () => {
        navLinks.classList.toggle("active");
    });
}

// ฟังก์ชันแสดงแจ้งเตือน Toast
function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 3500);
}

// ฟังก์ชันจัดรูปแบบเวลา
function formatThaiTime(timestamp) {
    if (!timestamp) return "กำลังบันทึก...";
    const date = timestamp.toDate();
    return date.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) + " น.";
}

// =========================================================================
// 3. บันทึกข้อมูลรถเข้า / ลงทะเบียนเข้าอบรม (CREATE)
// =========================================================================
if (vehicleForm) {
    vehicleForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        // ป้องกันการกดซ้ำระหว่างบันทึก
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
            status: "IN", // IN = อยู่ในพื้นที่, OUT = ออกจากพื้นที่แล้ว
            checkInTime: serverTimestamp(),
            checkOutTime: null
        };

        try {
            await addDoc(vehiclesCollection, newRecord);
            vehicleForm.reset();
            showToast(`✅ บันทึกทะเบียน ${newRecord.plateNumber} สำเร็จ!`);
        } catch (error) {
            console.error("Error adding document: ", error);
            showToast("❌ เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล กรุณาตรวจสอบ Firebase Config");
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = `<i class="ph-bold ph-check-circle"></i> บันทึกข้อมูลรถเข้าพื้นที่`;
        }
    });
}

// =========================================================================
// 4. ดึงข้อมูลแบบ Real-time และอัปเดตตาราง (READ)
// =========================================================================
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

            // คำนวณสถิติ
            if (data.status === "IN") insideCount++;
            if (data.checkInTime && data.checkInTime.toDate().toDateString() === todayStr) {
                todayCount++;
            }
            if (data.driverRole.includes("อบรม") || data.driverRole.includes("ติดต่อ")) {
                visitorCount++;
            }
        });

        // อัปเดตตัวเลขบนการ์ด
        statInside.textContent = insideCount;
        statTodayIn.textContent = todayCount;
        statVisitor.textContent = visitorCount;

        renderTable(allVehiclesData);
    }, (error) => {
        console.error("Firestore Snapshot Error:", error);
        tableBody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center" style="color: #dc2626; padding: 24px;">
                    ⚠️ ยังไม่ได้เชื่อมต่อ Firebase หรือสิทธิ์เข้าถึงถูกปิดกั้น (ตรวจสอบไฟล์ src/js/app.js)
                </td>
            </tr>
        `;
    });
}

// ฟังก์ชันวาดตาราง
function renderTable(dataList) {
    if (dataList.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center text-muted" style="padding: 32px;">
                    ยังไม่มีรายการบันทึกยานพาหนะในระบบ
                </td>
            </tr>
        `;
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

// =========================================================================
// 5. บันทึกเวลารถออก (UPDATE)
// =========================================================================
window.handleCheckOut = async (docId, plateNumber) => {
    if (!confirm(`ยืนยันการบันทึกเวลา "ออก" ของรถทะเบียน ${plateNumber} ใช่หรือไม่?`)) return;

    try {
        const docRef = doc(db, "vehicle_logs", docId);
        await updateDoc(docRef, {
            status: "OUT",
            checkOutTime: serverTimestamp()
        });
        showToast(`🚗 บันทึกเวลาออกทะเบียน ${plateNumber} เรียบร้อย`);
    } catch (error) {
        console.error("Error updating status:", error);
        showToast("❌ ไม่สามารถอัปเดตสถานะได้");
    }
};

// =========================================================================
// 6. ระบบค้นหาเรียลไทม์ (SEARCH)
// =========================================================================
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