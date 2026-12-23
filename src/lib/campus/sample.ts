import type { CampusLog, CampusMember, College } from "@/types";
import { addDays, istDate } from "@/lib/dates";
import { campusKg, getCampusAction } from "./actions";

/**
 * Sample colleges so the campus boards are never empty in a demo. They are clearly marked "Sample", use the
 * reserved .test domain (no real college can own it), and are built in memory, never saved. Anyone may join a
 * sample college to try the features without a college email.
 */

interface SampleSpec {
  id: string;
  name: string;
  city: string;
  aishe: string;
  domain: string;
  departments: string[];
  hostels: string[];
  students: number;
  /** How active its students are, 0-1. */
  zeal: number;
}

const SPECS: SampleSpec[] = [
  { id: "sample-college-chennai", name: "Sample Institute of Technology", city: "Chennai", aishe: "C-90001", domain: "sit-chennai.lifeos.test", departments: ["Civil", "CSE", "ECE", "EEE", "Mechanical"], hostels: ["Kaveri", "Vaigai", "Thamirabarani"], students: 26, zeal: 0.8 },
  { id: "sample-college-coimbatore", name: "Sample Arts and Science College", city: "Coimbatore", aishe: "C-90002", domain: "sasc-cbe.lifeos.test", departments: ["Commerce", "Computer Science", "English", "Physics"], hostels: ["Nilgiri", "Anamalai"], students: 18, zeal: 0.65 },
  { id: "sample-college-madurai", name: "Sample Polytechnic College", city: "Madurai", aishe: "C-90003", domain: "spc-madurai.lifeos.test", departments: ["Automobile", "Electrical", "Mechanical"], hostels: ["Meenakshi"], students: 12, zeal: 0.5 },
];

const FIRST = ["Aarthi", "Abdul", "Bala", "Deepa", "Dinesh", "Divya", "Gokul", "Harini", "Iniyan", "Janani", "Karthik", "Kavya", "Lakshmi", "Manoj", "Meena", "Naveen", "Nithya", "Pooja", "Pradeep", "Priya", "Rahul", "Ramya", "Sanjay", "Selvi", "Sneha", "Surya", "Tamil", "Uma", "Vignesh", "Yazhini"];
const INITIAL = "ABDGKMNPRSTV";

function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SampleCampus {
  colleges: College[];
  members: CampusMember[];
  logs: CampusLog[];
  names: Map<string, string>;
}

const g = globalThis as typeof globalThis & { __lifeosSampleCampus?: { day: string; data: SampleCampus } };

/** The sample campus for today. Rebuilt once a day so its logs stay within the last few weeks. */
export function sampleCampus(now: Date = new Date()): SampleCampus {
  const today = istDate(now);
  if (g.__lifeosSampleCampus?.day === today) return g.__lifeosSampleCampus.data;
  const createdAt = `${addDays(today, -60)}T04:30:00.000Z`;
  const colleges: College[] = [];
  const members: CampusMember[] = [];
  const logs: CampusLog[] = [];
  const names = new Map<string, string>();

  SPECS.forEach((spec, ci) => {
    const rand = prng(9001 + ci * 77);
    colleges.push({ id: spec.id, name: spec.name, aisheCode: spec.aishe, city: spec.city, website: `https://${spec.domain}`, domain: spec.domain, publishedEmails: [`principal@${spec.domain}`], departments: spec.departments, hostels: spec.hostels, status: "verified", proof: "sample", dnsToken: "sample", verifiedAt: createdAt, coordinatorId: `${spec.id}-coordinator`, isSample: true, createdAt });
    for (let i = 0; i < spec.students; i++) {
      const userId = `${spec.id}-s${String(i + 1).padStart(2, "0")}`;
      names.set(userId, `${FIRST[(i * 7 + ci * 11) % FIRST.length]} ${INITIAL[(i * 5 + ci) % INITIAL.length]}`);
      const department = spec.departments[i % spec.departments.length];
      const hostel = rand() < 0.6 ? spec.hostels[Math.floor(rand() * spec.hostels.length)] : null;
      members.push({ userId, collegeId: spec.id, role: "student", department, hostel, status: "active", proof: "sample", joinedAt: createdAt });
      const keen = spec.zeal * (0.4 + rand() * 0.9);
      // Checked campus actions: events with QR check-in and approved photo logs.
      const events: [string, number][] = [["switch-off-patrol", 3], ["bus-cycle-week", 50], ["hostel-energy-battle", 20], ["bus-instead-of-bike", 12], ["meter-saving", 8]];
      events.forEach(([actionId, qty], k) => {
        if (rand() > keen) return;
        if (actionId === "hostel-energy-battle" && !hostel) return;
        const action = getCampusAction(actionId)!;
        const day = addDays(today, -Math.floor(rand() * 28) - 1);
        const quantity = Math.round(qty * (0.6 + rand() * 0.8));
        logs.push({ id: `${userId}-v${k}`, userId, collegeId: spec.id, actionId, quantity, kg: campusKg(action, quantity), trust: "verified", evidence: action.kind === "mission" ? "qr" : "photo", status: "approved", dedupeKey: `sample-${k}`, loggedOn: day, seconds: [], createdAt: `${day}T06:00:00.000Z` });
      });
      // Honor habits on a few days.
      const habitDays = Math.floor(keen * 9);
      for (let d = 0; d < habitDays; d++) {
        const actionId = rand() < 0.6 ? "empty-room-off" : "walked-short-trip";
        const action = getCampusAction(actionId)!;
        const quantity = actionId === "empty-room-off" ? 1 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 4);
        const day = addDays(today, -d * 2 - 1);
        logs.push({ id: `${userId}-h${d}`, userId, collegeId: spec.id, actionId, quantity, kg: campusKg(action, quantity), trust: "honor", evidence: "honor", status: "approved", dedupeKey: `sample-h-${d}`, loggedOn: day, seconds: rand() < 0.4 ? ["sample"] : [], createdAt: `${day}T12:00:00.000Z` });
      }
    }
  });

  const data = { colleges, members, logs, names };
  g.__lifeosSampleCampus = { day: today, data };
  return data;
}

export const isSampleCollegeId = (id: string) => SPECS.some((s) => s.id === id);
