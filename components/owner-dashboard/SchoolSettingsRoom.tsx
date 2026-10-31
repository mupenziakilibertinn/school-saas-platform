"use client";

import React, { useState } from "react";
import { useSchool } from "@/context/SchoolContext";

interface SubjectConfig {
  id: string;
  level: "nursery" | "primary" | "oLevel" | "aLevel";
  classStream: string;
  name: string;
  testsMax: number;
  midtermsMax: number;
  examsMax: number;
}

export default function SchoolSettingsRoom() {
  const { academicYear, currentTerm } = useSchool();

  // 1. School Identity & Official Assets
  const [schoolName, setSchoolName] = useState("New Generation School");
  const [schoolEmail, setSchoolEmail] = useState("info@newgenerationschool.rw");
  const [schoolMotto, setSchoolMotto] = useState("Excellence and Integrity in Education");
  const [schoolSlogan, setSchoolSlogan] = useState("Building Tomorrow's Leaders Today");
  const [phone1, setPhone1] = useState("+250785379994");
  const [phone2, setPhone2] = useState("+250788000000");
  const [brandColor, setBrandColor] = useState("#D97706");

  // File Upload State placeholders for Logo, Stamp, Signature
  const [logoName, setLogoName] = useState("ngs_logo.png");
  const [stampName, setStampName] = useState("ngs_official_stamp.png");
  const [signatureName, setSignatureName] = useState("headteacher_signature.png");

  // 2. Level Toggles & Multilingual Engine
  const [levels, setLevels] = useState({
    nursery: { enabled: true, language: "English" },
    primary: { enabled: true, language: "Kinyarwanda" },
    oLevel: { enabled: false, language: "English" },
    aLevel: { enabled: false, language: "French" },
  });

  // 3. Midterm Frequency Selector (1, 2, or 3 midterms)
  const [midtermFrequency, setMidtermFrequency] = useState<"1" | "2" | "3">("2");

  // 4. Dynamic Subject & Scoring Configuration per Active Level / Class
  const [subjects, setSubjects] = useState<SubjectConfig[]>([
    { id: "1", level: "primary", classStream: "P1 A", name: "Mathematics", testsMax: 20, midtermsMax: 30, examsMax: 50 },
    { id: "2", level: "primary", classStream: "P1 A", name: "English", testsMax: 20, midtermsMax: 30, examsMax: 50 },
  ]);

  // New Subject Form State
  const [newSubName, setNewSubName] = useState("");
  const [newSubLevel, setNewSubLevel] = useState<"nursery" | "primary" | "oLevel" | "aLevel">("primary");
  const [newSubStream, setNewSubStream] = useState("P1 A");
  const [newTestsMax, setNewTestsMax] = useState<string>("");
  const [newMidMax, setNewMidMax] = useState<string>("");
  const [newExamMax, setNewExamMax] = useState<string>("");

  // Inline Editing State
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<SubjectConfig>({
    id: "",
    level: "primary",
    classStream: "P1 A",
    name: "",
    testsMax: 0,
    midtermsMax: 0,
    examsMax: 0,
  });

  // 5. Calculation Formula Engine
  const [activeFormulaLevel, setActiveFormulaLevel] = useState<"nursery" | "primary" | "oLevel" | "aLevel">("primary");
  const [formulas, setFormulas] = useState({
    nursery: "Continuous observation and milestone evaluations contribute 100%.",
    primary: "End-of-Term final marks = (Tests Total × Weight) + (Midterms Average × Weight) + (Exam Score × Weight). Scores below 50% flagged as failing.",
    oLevel: "National O-Level standard weighting rules applied.",
    aLevel: "Advanced Level subsidiary and major paper aggregate scoring rules applied.",
  });
  const [isEditingFormula, setIsEditingFormula] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim()) {
      alert("Please enter a subject name.");
      return;
    }

    if (!levels[newSubLevel].enabled) {
      alert(`Cannot add subject because the ${newSubLevel.toUpperCase()} level is currently disabled in Level Toggles.`);
      return;
    }

    const newEntry: SubjectConfig = {
      id: Date.now().toString(),
      level: newSubLevel,
      classStream: newSubStream,
      name: newSubName.trim(),
      testsMax: Number(newTestsMax) || 0,
      midtermsMax: Number(newMidMax) || 0,
      examsMax: Number(newExamMax) || 0,
    };

    setSubjects([...subjects, newEntry]);
    setNewSubName("");
    setNewTestsMax("");
    setNewMidMax("");
    setNewExamMax("");
  };

  const handleRemoveSubject = (id: string) => {
    setSubjects(subjects.filter((s) => s.id !== id));
  };

  const handleStartEdit = (subject: SubjectConfig) => {
    setEditingSubjectId(subject.id);
    setEditForm({ ...subject });
  };

  const handleSaveEdit = (id: string) => {
    setSubjects(subjects.map((s) => (s.id === id ? { ...editForm } : s)));
    setEditingSubjectId(null);
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage("All institutional assets, active levels, and updated subject marks successfully saved & synchronized!");
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  return (
    <div className="space-y-8 animate-fadeIn text-slate-900 pb-16">
      
      {/* Header Banner */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-indigo-600 font-extrabold text-[10px] uppercase tracking-widest bg-indigo-50 px-3 py-1 rounded-md border border-indigo-200">
            🏛️ Institutional Configuration & Governance Engine
          </span>
          <h2 className="text-2xl font-black text-slate-900 mt-2">School Profile, Brand Assets & Dynamic Scoring</h2>
          <p className="text-xs text-slate-600 mt-1">Manage official logos, stamps, signatures, active levels, midterm counts, and class-specific subjects.</p>
        </div>
        {successMessage && (
          <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs rounded-xl font-bold">
            {successMessage}
          </div>
        )}
      </div>

      <form onSubmit={handleSaveAll} className="space-y-8">

        {/* 1. School Identity & Official Assets Upload */}
        <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
          <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
            <span>🏷️</span>
            <span>School Identity & Official Document Assets</span>
          </h3>
          <p className="text-xs text-slate-600">Upload logos, official school stamps, and head teacher signatures that dynamically render on all official report cards and transcripts.</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">School Name *</label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                required
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm font-medium focus:outline-none focus:border-indigo-600 shadow-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Official School Email *</label>
              <input
                type="email"
                value={schoolEmail}
                onChange={(e) => setSchoolEmail(e.target.value)}
                required
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:border-indigo-600 shadow-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">School Motto (Mandatory) *</label>
              <input
                type="text"
                value={schoolMotto}
                onChange={(e) => setSchoolMotto(e.target.value)}
                required
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm font-medium focus:outline-none focus:border-indigo-600 shadow-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number 1 *</label>
              <input
                type="text"
                value={phone1}
                onChange={(e) => setPhone1(e.target.value)}
                required
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:border-indigo-600 shadow-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number 2 *</label>
              <input
                type="text"
                value={phone2}
                onChange={(e) => setPhone2(e.target.value)}
                required
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:border-indigo-600 shadow-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Primary Brand Color</label>
              <div className="flex items-center space-x-3">
                <input
                  type="color"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="w-12 h-11 bg-white border border-slate-300 rounded-xl cursor-pointer p-1 shadow-sm"
                />
                <input
                  type="text"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="flex-1 px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm font-mono uppercase shadow-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-slate-200">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <span className="text-xs font-bold text-slate-700">🖼️ School Logo Upload</span>
              <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-600">
                <span>{logoName}</span>
                <label className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg cursor-pointer transition">
                  Browse
                  <input type="file" onChange={(e) => e.target.files?.[0] && setLogoName(e.target.files[0].name)} className="hidden" />
                </label>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <span className="text-xs font-bold text-slate-700">🎖️ Official School Stamp</span>
              <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-600">
                <span>{stampName}</span>
                <label className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg cursor-pointer transition">
                  Browse
                  <input type="file" onChange={(e) => e.target.files?.[0] && setStampName(e.target.files[0].name)} className="hidden" />
                </label>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <span className="text-xs font-bold text-slate-700">✍️ Head Teacher Signature</span>
              <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-600">
                <span>{signatureName}</span>
                <label className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg cursor-pointer transition">
                  Browse
                  <input type="file" onChange={(e) => e.target.files?.[0] && setSignatureName(e.target.files[0].name)} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Level Toggles, Multilingual Engine & Midterm Frequency */}
        <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
                <span>🌐</span>
                <span>Active Educational Levels & Report Languages</span>
              </h3>
              <p className="text-xs text-slate-600">Enable tiers and configure report card languages (English, French, Kinyarwanda, Kiswahili).</p>
            </div>

            <div className="bg-white px-4 py-2.5 rounded-2xl border border-slate-300 shadow-sm flex items-center space-x-3">
              <span className="text-xs font-extrabold text-slate-700 uppercase">Midterms Per Term:</span>
              <select
                value={midtermFrequency}
                onChange={(e: any) => setMidtermFrequency(e.target.value)}
                className="px-3 py-1.5 bg-indigo-50 border border-indigo-300 text-indigo-900 font-black text-xs rounded-xl"
              >
                <option value="1">1 Midterm</option>
                <option value="2">2 Midterms</option>
                <option value="3">3 Midterms</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            
            {/* Nursery */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex justify-between items-center">
                <span className="font-bold text-sm text-slate-900">Nursery Level</span>
                <input
                  type="checkbox"
                  checked={levels.nursery.enabled}
                  onChange={(e) => setLevels({...levels, nursery: {...levels.nursery, enabled: e.target.checked}})}
                  className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Report Language</label>
                <select
                  value={levels.nursery.language}
                  onChange={(e) => setLevels({...levels, nursery: {...levels.nursery, language: e.target.value}})}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                >
                  <option value="English">English</option>
                  <option value="French">French</option>
                  <option value="Kinyarwanda">Kinyarwanda</option>
                  <option value="Kiswahili">Kiswahili</option>
                </select>
              </div>
            </div>

            {/* Primary */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex justify-between items-center">
                <span className="font-bold text-sm text-slate-900">Primary Level</span>
                <input
                  type="checkbox"
                  checked={levels.primary.enabled}
                  onChange={(e) => setLevels({...levels, primary: {...levels.primary, enabled: e.target.checked}})}
                  className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Report Language</label>
                <select
                  value={levels.primary.language}
                  onChange={(e) => setLevels({...levels, primary: {...levels.primary, language: e.target.value}})}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                >
                  <option value="English">English</option>
                  <option value="French">French</option>
                  <option value="Kinyarwanda">Kinyarwanda</option>
                  <option value="Kiswahili">Kiswahili</option>
                </select>
              </div>
            </div>

            {/* O-Level */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex justify-between items-center">
                <span className="font-bold text-sm text-slate-900">Secondary (O-Level)</span>
                <input
                  type="checkbox"
                  checked={levels.oLevel.enabled}
                  onChange={(e) => setLevels({...levels, oLevel: {...levels.oLevel, enabled: e.target.checked}})}
                  className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Report Language</label>
                <select
                  value={levels.oLevel.language}
                  onChange={(e) => setLevels({...levels, oLevel: {...levels.oLevel, language: e.target.value}})}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                >
                  <option value="English">English</option>
                  <option value="French">French</option>
                  <option value="Kinyarwanda">Kinyarwanda</option>
                  <option value="Kiswahili">Kiswahili</option>
                </select>
              </div>
            </div>

            {/* A-Level */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex justify-between items-center">
                <span className="font-bold text-sm text-slate-900">Secondary (A-Level)</span>
                <input
                  type="checkbox"
                  checked={levels.aLevel.enabled}
                  onChange={(e) => setLevels({...levels, aLevel: {...levels.aLevel, enabled: e.target.checked}})}
                  className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Report Language</label>
                <select
                  value={levels.aLevel.language}
                  onChange={(e) => setLevels({...levels, aLevel: {...levels.aLevel, language: e.target.value}})}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                >
                  <option value="English">English</option>
                  <option value="French">French</option>
                  <option value="Kinyarwanda">Kinyarwanda</option>
                  <option value="Kiswahili">Kiswahili</option>
                </select>
              </div>
            </div>

          </div>
        </div>

        {/* 3. SUBJECT REGISTRATION & EDITABLE MARKS ENGINE */}
        <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
          <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
            <span>📚</span>
            <span>Subject Registration & Custom Max Marks (Per Class & Level)</span>
          </h3>
          <p className="text-xs text-slate-600">Register subjects, set custom maximum marks, or edit existing subject configurations instantly.</p>

          {/* Register New Subject Sub-Form */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h4 className="text-xs font-black text-indigo-700 uppercase tracking-wider">+ Register New Subject & Custom Marks</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Level</label>
                <select
                  value={newSubLevel}
                  onChange={(e: any) => setNewSubLevel(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                >
                  {levels.nursery.enabled && <option value="nursery">Nursery</option>}
                  {levels.primary.enabled && <option value="primary">Primary</option>}
                  {levels.oLevel.enabled && <option value="oLevel">O-Level</option>}
                  {levels.aLevel.enabled && <option value="aLevel">A-Level</option>}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Class Stream</label>
                <select
                  value={newSubStream}
                  onChange={(e) => setNewSubStream(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                >
                  <option value="Baby Class">Baby Class</option>
                  <option value="P1 A">P1 A</option>
                  <option value="P2 A">P2 A</option>
                  <option value="P6 A">P6 A</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Subject Name</label>
                <input
                  type="text"
                  placeholder="e.g. Mathematics"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Tests Max Marks</label>
                <input
                  type="number"
                  placeholder="e.g. 20"
                  value={newTestsMax}
                  onChange={(e) => setNewTestsMax(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Midterms Max ({midtermFrequency} Mid)</label>
                <input
                  type="number"
                  placeholder="e.g. 30"
                  value={newMidMax}
                  onChange={(e) => setNewMidMax(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Exams Max Marks</label>
                <input
                  type="number"
                  placeholder="e.g. 50"
                  value={newExamMax}
                  onChange={(e) => setNewExamMax(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleAddSubject}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl shadow-md transition"
              >
                + Register Subject & Marks
              </button>
            </div>
          </div>

          {/* Subjects Table with Inline Editing */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-inner">
            <table className="w-full text-left text-sm text-slate-800">
              <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-black border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Educational Level</th>
                  <th className="px-5 py-3">Class Stream</th>
                  <th className="px-5 py-3">Subject Name</th>
                  <th className="px-5 py-3 font-mono">Tests Max</th>
                  <th className="px-5 py-3 font-mono">Midterms Max</th>
                  <th className="px-5 py-3 font-mono">Exams Max</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {subjects.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-6 text-center text-slate-400 font-medium">
                      No subjects registered yet. Use the form above to add subjects.
                    </td>
                  </tr>
                ) : (
                  subjects.map((s) => {
                    const isEditing = editingSubjectId === s.id;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50 transition">
                        {isEditing ? (
                          <>
                            <td className="px-5 py-3">
                              <select
                                value={editForm.level}
                                onChange={(e: any) => setEditForm({...editForm, level: e.target.value})}
                                className="px-2 py-1 bg-slate-100 border rounded font-bold uppercase text-indigo-600"
                              >
                                {levels.nursery.enabled && <option value="nursery">Nursery</option>}
                                {levels.primary.enabled && <option value="primary">Primary</option>}
                                {levels.oLevel.enabled && <option value="oLevel">O-Level</option>}
                                {levels.aLevel.enabled && <option value="aLevel">A-Level</option>}
                              </select>
                            </td>
                            <td className="px-5 py-3">
                              <input
                                type="text"
                                value={editForm.classStream}
                                onChange={(e) => setEditForm({...editForm, classStream: e.target.value})}
                                className="w-20 px-2 py-1 bg-slate-100 border rounded font-bold"
                              />
                            </td>
                            <td className="px-5 py-3">
                              <input
                                type="text"
                                value={editForm.name}
                                onChange={(e) => setEditForm({...editForm, name: e.target.value})}
                                className="w-full px-2 py-1 bg-slate-100 border rounded font-black"
                              />
                            </td>
                            <td className="px-5 py-3">
                              <input
                                type="number"
                                value={editForm.testsMax}
                                onChange={(e) => setEditForm({...editForm, testsMax: Number(e.target.value)})}
                                className="w-16 px-2 py-1 bg-slate-100 border rounded font-mono font-bold"
                              />
                            </td>
                            <td className="px-5 py-3">
                              <input
                                type="number"
                                value={editForm.midtermsMax}
                                onChange={(e) => setEditForm({...editForm, midtermsMax: Number(e.target.value)})}
                                className="w-16 px-2 py-1 bg-slate-100 border rounded font-mono font-bold"
                              />
                            </td>
                            <td className="px-5 py-3">
                              <input
                                type="number"
                                value={editForm.examsMax}
                                onChange={(e) => setEditForm({...editForm, examsMax: Number(e.target.value)})}
                                className="w-16 px-2 py-1 bg-slate-100 border rounded font-mono font-bold"
                              />
                            </td>
                            <td className="px-5 py-3 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(s.id)}
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSubjectId(null)}
                                className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg font-bold"
                              >
                                Cancel
                              </button>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-5 py-3 font-bold uppercase text-indigo-600">{s.level}</td>
                            <td className="px-5 py-3 font-semibold">{s.classStream}</td>
                            <td className="px-5 py-3 font-black text-slate-900">{s.name}</td>
                            <td className="px-5 py-3 font-mono font-bold">{s.testsMax} Marks</td>
                            <td className="px-5 py-3 font-mono font-bold">{s.midtermsMax} Marks</td>
                            <td className="px-5 py-3 font-mono font-bold">{s.examsMax} Marks</td>
                            <td className="px-5 py-3 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(s)}
                                className="px-3 py-1 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-lg font-bold transition"
                              >
                                ✏️ Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveSubject(s.id)}
                                className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg font-bold transition"
                              >
                                Remove
                              </button>
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 4. Grade & Assessment Calculation Formula Engine */}
        <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-4">
            <div>
              <span className="text-indigo-600 font-extrabold text-[10px] uppercase tracking-widest bg-indigo-50 px-3 py-1 rounded-md border border-indigo-200">
                CALCULATION ENGINE
              </span>
              <h3 className="text-lg font-black text-slate-900 mt-2">Grade & Assessment Calculation Formula Engine</h3>
              <p className="text-xs text-slate-600">Dynamically bind calculation logic that auto-renders on official student report cards.</p>
            </div>

            <div className="flex items-center space-x-3">
              <select
                value={activeFormulaLevel}
                onChange={(e: any) => setActiveFormulaLevel(e.target.value)}
                className="px-4 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 shadow-sm"
              >
                {levels.nursery.enabled && <option value="nursery">Nursery Level</option>}
                {levels.primary.enabled && <option value="primary">Primary Level</option>}
                {levels.oLevel.enabled && <option value="oLevel">O-Level Secondary</option>}
                {levels.aLevel.enabled && <option value="aLevel">A-Level Secondary</option>}
              </select>

              <button
                type="button"
                onClick={() => setIsEditingFormula(!isEditingFormula)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl transition flex items-center space-x-2 shadow-sm border border-slate-700"
              >
                <span>{isEditingFormula ? "✓ Save & Apply Formula" : "✏️ Edit Formula"}</span>
              </button>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-inner space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-xs font-extrabold text-indigo-600 uppercase tracking-wider">
                Active Mathematical Weighting Logic ({activeFormulaLevel.toUpperCase()})
              </span>
              <span className="text-[11px] text-emerald-700 font-mono font-bold bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                🟢 Auto-Synced to Backend Calculation Script
              </span>
            </div>

            {isEditingFormula ? (
              <textarea
                value={formulas[activeFormulaLevel]}
                onChange={(e) => setFormulas({...formulas, [activeFormulaLevel]: e.target.value})}
                rows={4}
                className="w-full p-4 bg-slate-50 border border-indigo-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:border-indigo-600 shadow-sm"
              />
            ) : (
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 font-mono leading-relaxed">
                {formulas[activeFormulaLevel]}
              </div>
            )}
          </div>
        </div>

        {/* Global Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-8 py-3.5 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-black text-xs rounded-2xl transition shadow-xl"
          >
            💾 Save All Institutional & Subject Configuration
          </button>
        </div>

      </form>
    </div>
  );
}