import { PatientRecord } from "./patient-types";

export const INITIAL_SAMPLE_PATIENTS: PatientRecord[] = [
  {
    id: "sample-1",
    patientNo: "DSH-2025-0001",
    fullName: "Priya Sharma",
    age: 28,
    dob: "1997-04-12",
    gender: "Female",
    phone: "9876543210",
    email: "priya.sharma97@gmail.com",
    address: "B-42, Pocket 1, Mayur Vihar Phase 1, New Delhi",
    chiefComplaints: "Throbbing right-sided hemicrania (migraine) triggered by sun exposure and mental stress. Accompanied by nausea, zigzag photophobia, and visual aura since 2 years.",
    pastMedicalHistory: "Recurrent sinusitis in teens. Family history of maternal migraine. No surgical history.",
    allergies: "Sulfur antibiotics (causes skin rash). Sensitive to direct midday sun.",
    visitDate: "2025-05-10",
    diagnosis: "Classical Migraine with Aura (Constitutional Natrum Muriaticum constitution)",
    prescription: "Natrum Muriaticum 200C (Single dose stat in morning) followed by Sac Lac pills TDS x 15 days.",
    nextFollowUpDate: "2025-05-25",
    totalVisits: 2,
    visitHistory: [
      {
        visitId: "v-1-1",
        visitDate: "2025-05-10",
        chiefComplaints: "Right-sided throbbing migraine, nausea, photophobia, 2-3 episodes per week.",
        diagnosis: "Chronic Migraine with Visual Aura",
        prescription: "Natrum Muriaticum 200C stat + SL 4 pills TDS x 15 days",
        notes: "Advised salt reduction in raw form, adequate hydration, blue light glasses for screen work.",
        nextFollowUpDate: "2025-05-25",
        recordedAt: "2025-05-10T10:30:00.000Z"
      },
      {
        visitId: "v-1-2",
        visitDate: "2025-05-25",
        chiefComplaints: "Significant improvement. Only 1 mild headache episode in last 15 days, no nausea.",
        diagnosis: "Migraine in Remission - Positive Healing Response",
        prescription: "Kali Phos 6X bio-chemic 4 tabs BD x 30 days. SOS Glonoin 30C if sun headache occurs.",
        notes: "Sleep cycle regularized. Patient feeling refreshed and mentally alert.",
        nextFollowUpDate: "2025-06-25",
        recordedAt: "2025-05-25T11:15:00.000Z"
      }
    ],
    createdAt: "2025-05-10T10:30:00.000Z",
    updatedAt: "2025-05-25T11:15:00.000Z"
  },
  {
    id: "sample-2",
    patientNo: "DSH-2025-0002",
    fullName: "Rajesh Verma",
    age: 46,
    dob: "1979-08-20",
    gender: "Male",
    phone: "9811223344",
    email: "rajesh.verma.delhi@outlook.com",
    address: "Flat 304, Green Valley Apartments, Mathura Road, Badarpur, New Delhi",
    chiefComplaints: "Nocturnal dry spasmodic cough and breathlessness aggravated between 1:00 AM - 3:00 AM. Inability to lie flat, needs warm sips of water for temporary relief.",
    pastMedicalHistory: "Seasonal allergic rhinitis since 8 years. Mild hypertension (under lifestyle management).",
    allergies: "House dust mites, cold drafts, chilled drinks.",
    visitDate: "2025-05-14",
    diagnosis: "Extrinsic Bronchial Asthma with Allergic Rhinitis (Arsenicum Album state)",
    prescription: "Arsenicum Album 30C - 4 globules thrice daily for 7 days, followed by Blatta Orientalis Q 10 drops in warm water PRN.",
    nextFollowUpDate: "2025-05-28",
    totalVisits: 1,
    visitHistory: [
      {
        visitId: "v-2-1",
        visitDate: "2025-05-14",
        chiefComplaints: "Spasmodic cough at night (1-3 AM), thirst for small sips, restless anxiety.",
        diagnosis: "Allergic Bronchial Asthma",
        prescription: "Arsenicum Album 30C TDS x 7 days; Blatta Ori Q SOS",
        notes: "Spirometry advised if symptoms persist. Avoid air conditioner directly on face.",
        nextFollowUpDate: "2025-05-28",
        recordedAt: "2025-05-14T18:45:00.000Z"
      }
    ],
    createdAt: "2025-05-14T18:45:00.000Z",
    updatedAt: "2025-05-14T18:45:00.000Z"
  },
  {
    id: "sample-3",
    patientNo: "DSH-2025-0003",
    fullName: "Aarav Gupta",
    age: 7,
    dob: "2018-11-05",
    gender: "Child",
    phone: "9955112233",
    email: "manish.gupta.parent@gmail.com",
    address: "H.No. 12, Gali No. 4, Jaitpur Extension, Badarpur, New Delhi",
    chiefComplaints: "Recurrent hypertrophied tonsillitis with cervical lymphadenopathy. Catches cold with slightest weather transition. Mouth breathing and mild snoring at night.",
    pastMedicalHistory: "Frequent antibiotic courses in past 2 years with temporary relief followed by recurrence.",
    allergies: "Ice cream, cold refrigerated foods.",
    visitDate: "2025-05-18",
    diagnosis: "Chronic Follicular Tonsillitis with Adenoid Hypertrophy (Grade II)",
    prescription: "Baryta Carbonica 30C - 4 pills once daily in evening x 21 days + Calcarea Fluorica 6X 2 tabs twice daily.",
    nextFollowUpDate: "2025-06-08",
    totalVisits: 1,
    visitHistory: [
      {
        visitId: "v-3-1",
        visitDate: "2025-05-18",
        chiefComplaints: "Swollen tonsils, sore throat on cold intake, mouth breathing during sleep.",
        diagnosis: "Chronic Tonsillitis & Adenoid Hypertrophy",
        prescription: "Baryta Carb 30C OD (eve) + Calc Fluor 6X BD x 21 days",
        notes: "Gargle with warm saline. Reassured parents that surgery can be avoided if homeopathic treatment is continued consistently.",
        nextFollowUpDate: "2025-06-08",
        recordedAt: "2025-05-18T16:00:00.000Z"
      }
    ],
    createdAt: "2025-05-18T16:00:00.000Z",
    updatedAt: "2025-05-18T16:00:00.000Z"
  },
  {
    id: "sample-4",
    patientNo: "DSH-2025-0004",
    fullName: "Sunita Mehra",
    age: 33,
    dob: "1992-02-14",
    gender: "Female",
    phone: "9717889900",
    email: "sunita.mehra.hr@gmail.com",
    address: "C-88, Sarita Vihar, Pocket K, New Delhi",
    chiefComplaints: "Secondary amenorrhea and oligomenorrhea (cycles delayed by 45-60 days). Hormonal acne along jawline, mild hirsutism, and mood swings with tendency to weep easily.",
    pastMedicalHistory: "Pelvic USG confirmed Bilateral Polycystic Ovaries (multiple subcentimetric peripheral follicles). Hypothyroidism (TSH 5.8 mIU/L).",
    allergies: "No known drug allergies. Fatty/fried foods cause sluggish digestion.",
    visitDate: "2025-05-20",
    diagnosis: "Polycystic Ovarian Syndrome (PCOS) with Mild Subclinical Hypothyroidism",
    prescription: "Pulsatilla Nigricans 200C - 4 globules alternate mornings for 14 days + Thyroidinum 3X 1 tab morning empty stomach.",
    nextFollowUpDate: "2025-06-15",
    totalVisits: 1,
    visitHistory: [
      {
        visitId: "v-4-1",
        visitDate: "2025-05-20",
        chiefComplaints: "PCOS, delayed periods (45-60 days), cystic chin acne, emotional weepiness craving open air.",
        diagnosis: "PCOS & Mild Hypothyroidism",
        prescription: "Pulsatilla 200C alt mornings + Thyroidinum 3X 1 tab OD empty stomach x 25 days",
        notes: "Advised 30 mins brisk walking daily, reduce refined carbs/sugars, maintain menstrual diary.",
        nextFollowUpDate: "2025-06-15",
        recordedAt: "2025-05-20T12:00:00.000Z"
      }
    ],
    createdAt: "2025-05-20T12:00:00.000Z",
    updatedAt: "2025-05-20T12:00:00.000Z"
  }
];
