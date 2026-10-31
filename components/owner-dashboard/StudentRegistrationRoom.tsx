"use client";

import React, { useState } from "react";
import { useSchool } from "@/context/SchoolContext";

export default function StudentRegistrationRoom() {
  const { students, addStudent, deleteStudent } = useSchool();
  
  // View mode: 'register' or 'roster'
  const [activeTab, setActiveTab] = useState<"register" | "roster">("register");

  // Single Student Form State
  const [singleName, setSingleName] = useState("");
  const [singleClass, setSingleClass] = useState("P1 A");
  const [singleGender, setSingleGender] = useState("Male");

  // Bulk Excel Paste State
  const [bulkClass, setBulkClass] = useState("P1 A");
  const [bulkText, setBulkText] = useState("");
  const [bulkRows, setBulkRows] = useState<{ name: string; gender: "Male" | "Female" }[]>([]);

  // Roster Viewer Filter
  const [observeClass, setObserveClass] = useState("P1 A");

  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Name formatter: First name uppercase, remaining title case
  const formatStudentName = (rawName: string) => {
    const parts = rawName.trim().replace(/\s+/g, " ").split(" ");
    if (parts.length === 0) return "";
    const surname = parts[0].toUpperCase();
    const rest = parts.slice(1).map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(" ");
    return rest ? `${surname} ${rest}` : surname;
  };

  const handleRegisterSingle = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!singleName.trim()) {
      setErrorMessage("Please enter the student's full name.");
      return;
    }

    const formattedName = formatStudentName(singleName);
    addStudent({
      name: formattedName,
      classStream: singleClass,
      gender: singleGender,
    });

    setSuccessMessage(`Successfully registered ${formattedName} into ${singleClass}!`);
    setSingleName("");
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handleParseBulkPaste = () => {
    if (!bulkText.trim()) {
      setErrorMessage("Please paste student names from Excel into the text area.");
      return;
    }

    const lines = bulkText.split("\n").filter(l => l.trim() !== "");
    const parsed = lines.map(line => ({
      name: formatStudentName(line.trim()),
      gender: "Male" as const,
    }));

    setBulkRows(parsed);
    setSuccessMessage(`Successfully parsed ${parsed.length} student rows from clipboard! Review and assign genders below.`);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handleSaveBulkStudents = () => {
    if (bulkRows.length === 0) {
      setErrorMessage("No bulk rows to save.");
      return;
    }

    bulkRows.forEach(row => {
      addStudent({
        name: row.name,
        classStream: bulkClass,
        gender: row.gender,
      });
    });

    setSuccessMessage(`Successfully saved ${bulkRows.length} students into ${bulkClass}! You can now view them in "Observe Registered Students".`);
    setBulkRows([]);
    setBulkText("");
    setTimeout(() => setSuccessMessage(""), 5000);
  };

  const handleCopyClassNames = (className: string) => {
    const classStudents = students.filter(s => s.classStream === className);
    const textList = classStudents.map((s, idx) => `${idx + 1}. ${s.name}`).join("\n");
    navigator.clipboard.writeText(textList);
    alert(`Copied ${classStudents.length} student names for ${className} to clipboard!`);
  };

  const observedStudents = students.filter(s => s.classStream === observeClass);
  const femaleObserveCount = observedStudents.filter(s => s.gender === "Female").length;
  const maleObserveCount = observedStudents.filter(s => s.gender === "Male").length;

  return (
    <div className="space-y-8 animate-fadeIn text-slate-900 pb-16">
      
      {/* Header Banner & Mode Switcher */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-indigo-600 font-extrabold text-[10px] uppercase tracking-widest bg-indigo-50 px-3 py-1 rounded-md border border-indigo-200">
            👨‍🎓 Student Registration & Roster Management Engine
          </span>
          <h2 className="text-2xl font-black text-slate-900 mt-2">Student Admissions & Class Rosters</h2>
          <p className="text-xs text-slate-600 mt-1">Register individual students or paste bulk rosters from Excel with automated name formatting.</p>
        </div>

        <div className="flex space-x-3">
          <button
            type="button"
            onClick={() => setActiveTab("register")}
            className={`px-5 py-2.5 rounded-xl font-black text-xs transition shadow-sm ${
              activeTab === "register" ? "bg-indigo-600 text-white" : "bg-white text-slate-700 border border-slate-300"
            }`}
          >
            + Register Students
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("roster")}
            className={`px-5 py-2.5 rounded-xl font-black text-xs transition shadow-sm ${
              activeTab === "roster" ? "bg-indigo-600 text-white" : "bg-white text-slate-700 border border-slate-300"
            }`}
          >
            👀 Observe Registered Students ({students.length})
          </button>
        </div>
      </div>

      {errorMessage && <div className="p-4 bg-red-100 border border-red-300 text-red-800 text-xs rounded-2xl font-bold">{errorMessage}</div>}
      {successMessage && <div className="p-4 bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs rounded-2xl font-bold">{successMessage}</div>}

      {activeTab === "register" ? (
        <div className="space-y-8">

          {/* 1. Single Student Registration Form */}
          <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
            <h3 className="text-base font-black text-slate-900">Single Student Registration</h3>
            <p className="text-xs text-slate-600">First name automatically formats to UPPERCASE, remaining names format to Title Case (e.g. MUGISHA Keza Brine).</p>

            <form onSubmit={handleRegisterSingle} className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Full Student Name *</label>
                <input
                  type="text"
                  placeholder="e.g. mugisha keza brine"
                  value={singleName}
                  onChange={(e) => setSingleName(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 shadow-sm"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Class Stream</label>
                <select
                  value={singleClass}
                  onChange={(e) => setSingleClass(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 shadow-sm"
                >
                  <option value="Baby Class">Baby Class</option>
                  <option value="P1 A">P1 A</option>
                  <option value="P2 A">P2 A</option>
                  <option value="P6 A">P6 A</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Gender</label>
                <select
                  value={singleGender}
                  onChange={(e) => setSingleGender(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 shadow-sm"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl shadow-md transition"
                >
                  + Save Child
                </button>
              </div>
            </form>
          </div>

          {/* 2. Bulk Excel Pasting Engine */}
          <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
            <h3 className="text-base font-black text-slate-900">Bulk Excel Paste & Column Controls</h3>
            <p className="text-xs text-slate-600">Copy a column of student names from Excel and paste them below to auto-split into rows.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Target Class Stream</label>
                <select
                  value={bulkClass}
                  onChange={(e) => setBulkClass(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 shadow-sm"
                >
                  <option value="Baby Class">Baby Class</option>
                  <option value="P1 A">P1 A</option>
                  <option value="P2 A">P2 A</option>
                  <option value="P6 A">P6 A</option>
                </select>
              </div>

              <div className="flex items-end space-x-2">
                <button
                  type="button"
                  onClick={() => { navigator.clipboard.readText().then(t => setBulkText(t)).catch(() => alert("Paste manually into text box")); }}
                  className="px-4 py-3 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition"
                >
                  📋 Paste from Clipboard
                </button>
                <button
                  type="button"
                  onClick={() => setBulkText("")}
                  className="px-4 py-3 bg-red-100 hover:bg-red-200 text-red-700 font-bold text-xs rounded-xl transition"
                >
                  Clear
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Paste Excel Column Data Here</label>
              <textarea
                rows={5}
                placeholder="Paste student names here..."
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                className="w-full p-4 bg-white border border-slate-300 rounded-2xl text-xs font-mono shadow-sm"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleParseBulkPaste}
                className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-amber-300 font-black text-xs rounded-xl shadow-md transition"
              >
                Process & Preview Rows →
              </button>
            </div>

            {/* Bulk Preview Table */}
            {bulkRows.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-inner space-y-4 p-4">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-black text-indigo-700 uppercase">Parsed Rows Preview ({bulkRows.length} Students)</span>
                  <button
                    type="button"
                    onClick={handleSaveBulkStudents}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition"
                  >
                    💾 Save All {bulkRows.length} Students to {bulkClass}
                  </button>
                </div>

                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-100 text-[10px] uppercase text-slate-600 font-black">
                    <tr>
                      <th className="p-3">#</th>
                      <th className="p-3">Formatted Name</th>
                      <th className="p-3">Gender Selector</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {bulkRows.map((r, idx) => (
                      <tr key={idx}>
                        <td className="p-3 font-mono font-bold">{idx + 1}</td>
                        <td className="p-3 font-black text-slate-900">{r.name}</td>
                        <td className="p-3">
                          <select
                            value={r.gender}
                            onChange={(e) => {
                              const updated = [...bulkRows];
                              updated[idx].gender = e.target.value as any;
                              setBulkRows(updated);
                            }}
                            className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-bold text-xs"
                          >
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

          </div>

        </div>
      ) : (
        /* OBSERVATION / ROSTER VIEWER TAB */
        <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-4">
            <div>
              <h3 className="text-base font-black text-slate-900">Class Roster & Observation Hub</h3>
              <p className="text-xs text-slate-600">Select a class stream below to view exact class size, sequential numbering, and student details.</p>
            </div>

            <div className="flex items-center space-x-3">
              <label className="text-xs font-black text-slate-700 uppercase">Select Class:</label>
              <select
                value={observeClass}
                onChange={(e) => setObserveClass(e.target.value)}
                className="px-4 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
              >
                <option value="Baby Class">Baby Class</option>
                <option value="P1 A">P1 A</option>
                <option value="P2 A">P2 A</option>
                <option value="P6 A">P6 A</option>
              </select>

              <button
                type="button"
                onClick={() => handleCopyClassNames(observeClass)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm transition"
              >
                📋 Copy All Class Names
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-inner">
            <div className="bg-slate-100 px-6 py-3.5 border-b border-slate-200 flex flex-wrap justify-between items-center text-xs font-black text-slate-700 uppercase gap-2">
              <span>Class Stream: {observeClass}</span>
              <div className="flex items-center space-x-3 font-mono">
                <span className="text-pink-700 bg-pink-100 px-2.5 py-1 rounded-md border border-pink-200">Female: {femaleObserveCount}</span>
                <span className="text-blue-700 bg-blue-100 px-2.5 py-1 rounded-md border border-blue-200">Male: {maleObserveCount}</span>
                <span className="text-indigo-700 bg-indigo-100 px-2.5 py-1 rounded-md border border-indigo-200">Total: {observedStudents.length} Students</span>
              </div>
            </div>

            <table className="w-full text-left text-sm text-slate-800">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 font-black border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">No.</th>
                  <th className="px-6 py-3">Student Full Name</th>
                  <th className="px-6 py-3">Class Stream</th>
                  <th className="px-6 py-3">Gender</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {observedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-400 font-medium">
                      No students registered in {observeClass} yet. Use the register tab to add students.
                    </td>
                  </tr>
                ) : (
                  observedStudents.map((s, idx) => (
                    <tr key={s.id} className="hover:bg-slate-50 transition">
                      <td className="px-6 py-3.5 font-mono font-bold text-indigo-600">{idx + 1}</td>
                      <td className="px-6 py-3.5 font-black text-slate-900">{s.name}</td>
                      <td className="px-6 py-3.5 font-semibold">{s.classStream}</td>
                      <td className="px-6 py-3.5 font-medium">{s.gender}</td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => deleteStudent(s.id)}
                          className="px-3 py-1 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg font-bold transition"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
}