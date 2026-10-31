"use client";

import React, { useState } from "react";
import { useSchool } from "@/context/SchoolContext";

interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  gender: string;
  level: string;
  isClassTeacher: boolean;
  classTeacherStream?: string;
  classStream: string;
  subject: string;
  positionTitle?: string;
}

interface SubjectMapping {
  id: string;
  teacherName: string;
  classStream: string;
  subject: string;
}

export default function StaffManagementRoom() {
  const { teachers, addTeacher, deleteTeacher } = useSchool();

  // 1. Global School-Wide ID Badge Color Suite State (3 to 6 colors)
  const [globalBadgeColors, setGlobalBadgeColors] = useState<string[]>(["#047857", "#10B981", "#D97706"]);
  const [newColorInput, setNewColorInput] = useState("#4F46E5");

  // 2. Staff Registration Form State
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+250785379994");
  const [gender, setGender] = useState("Male");
  const [level, setLevel] = useState("Primary Level");
  const [isClassTeacher, setIsClassTeacher] = useState(false);
  const [classTeacherStream, setClassTeacherStream] = useState("P1 A");
  const [positionTitle, setPositionTitle] = useState("English Teacher");
  const [password, setPassword] = useState("");
  const [photoName, setPhotoName] = useState("teacher_passport.png");

  // 3. Subject Lesson Allocation Form State
  const [mappedTeacher, setMappedTeacher] = useState("TR. Felix");
  const [mappedClass, setMappedClass] = useState("P1");
  const [mappedSubject, setMappedSubject] = useState("Mathematics");
  const [subjectMappings, setSubjectMappings] = useState<SubjectMapping[]>([
    { id: "1", teacherName: "TR. Felix", classStream: "P1", subject: "Mathematics" },
    { id: "2", teacherName: "Jean Bosco", classStream: "P4", subject: "Mathematics" },
  ]);

  // Modal State for ID Badge Preview & Printing
  const [previewStaff, setPreviewStaff] = useState<StaffMember | null>(null);
  const [successMessage, setSuccessMessage] = useState("");

  const handleAddGlobalColor = () => {
    if (globalBadgeColors.length >= 6) {
      alert("Maximum 6 badge colors allowed.");
      return;
    }
    setGlobalBadgeColors([...globalBadgeColors, newColorInput]);
  };

  const handleRemoveGlobalColor = (index: number) => {
    if (globalBadgeColors.length <= 3) {
      alert("You must keep at least 3 colors in the global badge suite.");
      return;
    }
    setGlobalBadgeColors(globalBadgeColors.filter((_, i) => i !== index));
  };

  const handleRegisterStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password.trim()) {
      alert("Please fill in Teacher Name, Email, and Portal Password.");
      return;
    }

    addTeacher({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || "+250780000000",
      gender,
      classStream: isClassTeacher ? classTeacherStream : "General Staff",
      subject: positionTitle,
    });

    setSuccessMessage(`Successfully registered ${name.trim()} with portal access and institutional credentials!`);
    setName("");
    setEmail("");
    setPassword("");
    setPhone("+250785379994");
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handleBindSubjectMapping = (e: React.FormEvent) => {
    e.preventDefault();
    const newMapping: SubjectMapping = {
      id: Date.now().toString(),
      teacherName: mappedTeacher,
      classStream: mappedClass,
      subject: mappedSubject,
    };
    setSubjectMappings([newMapping, ...subjectMappings]);
    setSuccessMessage(`Successfully bound lesson allocation: ${mappedSubject} for ${mappedClass} assigned to ${mappedTeacher}!`);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handleImpersonateTeacher = (teacher: any) => {
    window.location.href = `/teacher-dashboard?email=${encodeURIComponent(teacher.email)}`;
  };

  return (
    <div className="space-y-8 animate-fadeIn text-slate-900 pb-16">
      
      {/* Header Banner */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-indigo-600 font-extrabold text-[10px] uppercase tracking-widest bg-indigo-50 px-3 py-1 rounded-md border border-indigo-200">
            👨‍🏫 Staff Credentialing & Subject Mapping Engine
          </span>
          <h2 className="text-2xl font-black text-slate-900 mt-2">Staff Registry, Portal Access & Subject Allocation</h2>
          <p className="text-xs text-slate-600 mt-1">Configure global badge color suites, register staff credentials, and map lesson allocations per class.</p>
        </div>
        {successMessage && (
          <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs rounded-xl font-bold">
            {successMessage}
          </div>
        )}
      </div>

      {/* 1. GLOBAL SCHOOL-WIDE ID BADGE COLOR SUITE */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-4">
        <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
          <span>🎨</span>
          <span>Global Institutional ID Badge Color Suite (School-Wide)</span>
        </h3>
        <p className="text-xs text-slate-600">Select the official color palette applied across all staff and student ID badges generated in the school.</p>
        
        <div className="flex flex-wrap items-center gap-3 pt-2">
          {globalBadgeColors.map((col, idx) => (
            <div key={idx} className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-xl border border-slate-300 shadow-sm">
              <span className="w-5 h-5 rounded-full border border-slate-400" style={{ backgroundColor: col }}></span>
              <span className="text-xs font-mono font-bold">{col}</span>
              {globalBadgeColors.length > 3 && (
                <button type="button" onClick={() => handleRemoveGlobalColor(idx)} className="text-red-500 font-bold ml-1">×</button>
              )}
            </div>
          ))}

          {globalBadgeColors.length < 6 && (
            <div className="flex items-center space-x-2">
              <input
                type="color"
                value={newColorInput}
                onChange={(e) => setNewColorInput(e.target.value)}
                className="w-10 h-10 bg-white border border-slate-300 rounded-xl p-1 cursor-pointer"
              />
              <button
                type="button"
                onClick={handleAddGlobalColor}
                className="px-3 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl"
              >
                + Add Color
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. REGISTER TEACHER & CREDENTIALS FORM */}
      <form onSubmit={handleRegisterStaff} className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
        <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
          <span>➕</span>
          <span>Register Teacher & Provision System Portal Access</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Teacher Full Name *</label>
            <input
              type="text"
              placeholder="e.g. Mizero Didier"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Login Email *</label>
            <input
              type="email"
              placeholder="e.g. didier@newgenerationschool.rw"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-mono shadow-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Portal Password *</label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-mono shadow-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number *</label>
            <input
              type="text"
              placeholder="e.g. +250798140895"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-mono shadow-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Gender *</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Position / Title on ID Badge *</label>
            <input
              type="text"
              placeholder="e.g. HT, English Teacher, DOS"
              value={positionTitle}
              onChange={(e) => setPositionTitle(e.target.value)}
              required
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Educational Level *</label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="Nursery Level">Nursery Level</option>
              <option value="Primary Level">Primary Level</option>
              <option value="Secondary O-Level">Secondary O-Level</option>
              <option value="Secondary A-Level">Secondary A-Level</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Is this teacher a Class Teacher?</label>
            <select
              value={isClassTeacher ? "yes" : "no"}
              onChange={(e) => setIsClassTeacher(e.target.value === "yes")}
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="no">No (Subject Teacher Only)</option>
              <option value="yes">Yes (Class Teacher)</option>
            </select>
          </div>

          {isClassTeacher && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Assigned Class Stream *</label>
              <select
                value={classTeacherStream}
                onChange={(e) => setClassTeacherStream(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
              >
                <option value="Baby Class">Baby Class</option>
                <option value="P1 A">P1 A</option>
                <option value="P2 A">P2 A</option>
                <option value="P6 A">P6 A</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Teacher Passport Photo Upload</label>
            <div className="flex items-center justify-between bg-white px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-600">
              <span>{photoName}</span>
              <label className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg cursor-pointer transition">
                Browse
                <input type="file" onChange={(e) => e.target.files?.[0] && setPhotoName(e.target.files[0].name)} className="hidden" />
              </label>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <button
            type="submit"
            className="px-8 py-3.5 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-black text-xs rounded-2xl transition shadow-xl"
          >
            💾 Save Staff & Provision Portal Credentials
          </button>
        </div>
      </form>

      {/* 3. MAP SUBJECT LESSON ALLOCATION */}
      <form onSubmit={handleBindSubjectMapping} className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
        <div>
          <span className="text-blue-600 font-extrabold text-[10px] uppercase tracking-widest bg-blue-50 px-3 py-1 rounded-md border border-blue-200">
            CURRICULUM MAPPING
          </span>
          <h3 className="text-lg font-black text-slate-900 mt-2">MAP SUBJECT LESSON ALLOCATION</h3>
          <p className="text-xs text-slate-600">Assign specific subjects to teachers per class stream across the school.</p>
        </div>

        <div className="space-y-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Select Teacher</label>
            <select
              value={mappedTeacher}
              onChange={(e) => setMappedTeacher(e.target.value)}
              className="w-full px-4 py-3.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="TR. Felix">TR. Felix</option>
              <option value="Mizero Didier">Mizero Didier</option>
              <option value="Jean Bosco">Jean Bosco</option>
              {teachers.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Select Class / Stream</label>
              <select
                value={mappedClass}
                onChange={(e) => setMappedClass(e.target.value)}
                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
              >
                <option value="P1">P1</option>
                <option value="P2">P2</option>
                <option value="P4">P4</option>
                <option value="P5">P5</option>
                <option value="P6">P6</option>
                <option value="Baby Class">Baby Class</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Select Subject</label>
              <select
                value={mappedSubject}
                onChange={(e) => setMappedSubject(e.target.value)}
                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
              >
                <option value="Mathematics">Mathematics</option>
                <option value="English">English</option>
                <option value="Science & Tech">Science & Tech</option>
                <option value="Social Studies">Social Studies</option>
                <option value="Kinyarwanda">Kinyarwanda</option>
              </select>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl shadow-lg transition uppercase tracking-wider"
            >
              BIND SUBJECT MAPPING ALLOCATION
            </button>
          </div>
        </div>

        {/* Bound Subject Mappings Table */}
        {subjectMappings.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-inner p-4 space-y-3">
            <h4 className="text-xs font-black text-slate-700 uppercase">Active Bound Subject Allocations ({subjectMappings.length})</h4>
            <div className="divide-y divide-slate-100 text-xs">
              {subjectMappings.map((m) => (
                <div key={m.id} className="py-2.5 flex justify-between items-center">
                  <span className="font-black text-slate-900">{m.teacherName}</span>
                  <span className="font-semibold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-md">{m.subject} → {m.classStream}</span>
                  <button
                    type="button"
                    onClick={() => setSubjectMappings(subjectMappings.filter(x => x.id !== m.id))}
                    className="text-red-600 font-bold hover:underline"
                  >
                    Unbind
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* 4. ACTIVE STAFF REGISTRY & IMPERSONATION TABLE */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
        <h3 className="text-base font-black text-slate-900">Active Staff Registry & Direct Portal Impersonation</h3>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-inner">
          <table className="w-full text-left text-sm text-slate-800">
            <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-black border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Teacher Name</th>
                <th className="px-5 py-3">Login Email</th>
                <th className="px-5 py-3">Position</th>
                <th className="px-5 py-3 text-center">Direct Login (Owner Mode)</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {teachers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-400 font-medium">
                    No staff registered yet.
                  </td>
                </tr>
              ) : (
                teachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 transition">
                    <td className="px-5 py-3 font-black text-slate-900">{t.name}</td>
                    <td className="px-5 py-3 font-mono text-indigo-600">{t.email}</td>
                    <td className="px-5 py-3 font-semibold">{t.subject}</td>
                    <td className="px-5 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleImpersonateTeacher(t)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black transition shadow-sm"
                      >
                        🚀 Enter Teacher Dashboard →
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => setPreviewStaff(t as any)}
                        className="px-3 py-1 bg-indigo-100 hover:bg-indigo-200 text-indigo-800 rounded-lg font-bold transition"
                      >
                        🪪 ID Badge
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTeacher(t.id)}
                        className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg font-bold transition"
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

      {/* 5. PROFESSIONAL PRINTABLE ID BADGE STUDIO MODAL WITH SCROLLING CONTAINER */}
      {previewStaff && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 overflow-y-auto flex items-center justify-center p-4 md:p-8">
          <div className="bg-white max-w-xl w-full rounded-3xl p-6 md:p-8 shadow-2xl border border-slate-200 space-y-6 my-auto">
            
            {/* Header with Back Button */}
            <div className="flex justify-between items-center pb-4 border-b border-slate-200">
              <div className="flex items-center space-x-3">
                <button
                  type="button"
                  onClick={() => setPreviewStaff(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-black text-xs transition flex items-center space-x-1"
                >
                  <span>←</span>
                  <span>Back to Registry</span>
                </button>
                <h3 className="text-base font-black text-slate-900">ID Card for {previewStaff.name}</h3>
              </div>
              <button
                onClick={() => setPreviewStaff(null)}
                className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full font-bold text-xs"
              >
                ✕
              </button>
            </div>

            {/* REALISTIC PRINTABLE ID CARD PREVIEW */}
            <div 
              className="w-full max-w-md mx-auto bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-300 relative flex flex-col justify-between"
              style={{ aspectRatio: '1.58 / 1' }}
            >
              {/* Curved Header */}
              <div 
                className="relative p-4 text-white overflow-hidden"
                style={{ 
                  background: `linear-gradient(135deg, ${globalBadgeColors[0]}, ${globalBadgeColors[1] || '#059669'})`,
                  borderBottomRightRadius: '50px'
                }}
              >
                <div className="flex justify-between items-start">
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-black tracking-wider">NEW GENERATION SCHOOL</h4>
                    <p className="text-[9px] text-amber-300 font-bold italic">Leaners today, Leaders tomorrow</p>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-white/20 border border-white/40 flex items-center justify-center text-[10px] font-bold">
                    NGS
                  </div>
                </div>
              </div>

              {/* Middle Content: Photo & Details */}
              <div className="p-5 flex items-center space-x-6 relative">
                <div className="w-28 h-28 rounded-full border-4 border-slate-200 shadow-md overflow-hidden bg-slate-100 flex items-center justify-center shrink-0">
                  <span className="text-xs font-bold text-slate-400">PHOTO</span>
                </div>

                <div className="space-y-3 flex-1">
                  <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight leading-none">{previewStaff.name}</h2>
                    <div className="h-0.5 w-full mt-1.5" style={{ backgroundColor: globalBadgeColors[0] }}></div>
                  </div>

                  <div className="space-y-1 text-xs font-bold text-slate-700">
                    <div className="flex items-center space-x-2">
                      <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px]">👤</span>
                      <span>Position : <span className="font-black text-slate-900">{previewStaff.subject || 'HT'}</span></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px]">📞</span>
                      <span className="font-mono">Phone : {previewStaff.phone}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Ribbon */}
              <div 
                className="py-2.5 px-4 text-white flex justify-between items-center text-xs font-black uppercase tracking-widest"
                style={{ background: `linear-gradient(90deg, ${globalBadgeColors[0]}, ${globalBadgeColors[1] || '#047857'})` }}
              >
                <span className="bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded text-[10px]">STAFF</span>
                <span className="text-[9px] font-mono tracking-normal">ID: NGS-2026-T01</span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex justify-between items-center pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPreviewStaff(null)}
                className="px-5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition"
              >
                ← Back to Staff Registry
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl shadow-md transition"
              >
                🪪 Print Official ID Badge
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}