"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useSchool } from "@/context/SchoolContext";

export default function LoginPage() {
  const router = useRouter();
  const { teachers } = useSchool();

  // Multi-Tenant School List (In a full DB, this comes from your tenants table)
  const [registeredSchools, setRegisteredSchools] = useState([
    { id: "ngs", name: "New Generation School", region: "Kicukiro, Kigali", code: "NGS-RW" },
    { id: "kps", name: "Kigali Parents School", region: "Gasabo, Kigali", code: "KPS-RW" },
    { id: "gsg", name: "Groupe Scolaire Gashora", region: "Bugesera, Eastern", code: "GSG-RW" },
  ]);

  const [selectedSchoolId, setSelectedSchoolId] = useState("ngs");
  const [role, setRole] = useState<"owner" | "teacher">("owner");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Get active tenant school details dynamically
  const activeSchool = registeredSchools.find((s) => s.id === selectedSchoolId) || registeredSchools[0];

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (role === "owner") {
      if (email.trim() && password) {
        // Pass school ID in query params so the dashboard knows which school is active
        router.push(`/owner-dashboard?school=${activeSchool.id}`);
      } else {
        setErrorMessage("Please enter valid administrator credentials.");
      }
    } else {
      const foundTeacher = teachers.find(
        (t) => t.email.toLowerCase() === email.trim().toLowerCase()
      );

      if (foundTeacher || (email.trim() && password)) {
        const targetEmail = foundTeacher ? foundTeacher.email : email.trim();
        router.push(`/teacher-dashboard?email=${encodeURIComponent(targetEmail)}&school=${activeSchool.id}`);
      } else {
        setErrorMessage("Teacher email not found in school registry.");
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-white font-sans flex items-center justify-center p-4 md:p-8 selection:bg-amber-500 selection:text-slate-950">
      
      {/* Background Decorative Glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl"></div>
      </div>

      <div className="max-w-md w-full bg-slate-900/90 border border-slate-800 rounded-3xl p-8 shadow-2xl relative z-10 space-y-6 backdrop-blur-xl">
        
        {/* DYNAMIC MULTI-TENANT SCHOOL SELECTOR */}
        <div className="space-y-1.5">
          <label className="block text-[10px] font-black uppercase tracking-wider text-amber-400">
            🏫 Select Target Institution (Multi-Tenant SaaS)
          </label>
          <select
            value={selectedSchoolId}
            onChange={(e) => setSelectedSchoolId(e.target.value)}
            className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-2xl text-xs font-black text-white focus:outline-none focus:border-amber-500 transition shadow-inner cursor-pointer"
          >
            {registeredSchools.map((school) => (
              <option key={school.id} value={school.id}>
                {school.name} ({school.region})
              </option>
            ))}
          </select>
        </div>

        {/* Dynamic Header Branding Based on Selected School */}
        <div className="text-center space-y-2 pt-2 border-t border-slate-800">
          <div className="inline-block px-3 py-1 bg-blue-900/60 border border-blue-700/60 rounded-full text-[10px] font-black uppercase tracking-widest text-blue-300">
            Tenant Code: {activeSchool.code}
          </div>
          <h1 className="text-xl font-black tracking-tight text-white">{activeSchool.name}</h1>
          <p className="text-xs text-slate-400">Enterprise School Management Portal</p>
        </div>

        {/* Role Toggle Switcher */}
        <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setRole("owner");
              setEmail("admin@school.rw");
              setErrorMessage("");
            }}
            className={`py-2.5 rounded-xl font-black text-xs transition ${
              role === "owner"
                ? "bg-amber-500 text-slate-950 shadow-lg"
                : "text-slate-400 hover:text-white"
            }`}
          >
            👑 School Owner
          </button>

          <button
            type="button"
            onClick={() => {
              setRole("teacher");
              setEmail("teacher@school.rw");
              setErrorMessage("");
            }}
            className={`py-2.5 rounded-xl font-black text-xs transition ${
              role === "teacher"
                ? "bg-amber-500 text-slate-950 shadow-lg"
                : "text-slate-400 hover:text-white"
            }`}
          >
            👨‍🏫 Educator
          </button>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="p-3 bg-red-950/80 border border-red-800 text-red-200 text-xs rounded-xl font-bold text-center">
            {errorMessage}
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
              {role === "owner" ? "Institutional Admin Email" : "Registered Educator Email"}
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@institution.rw"
              required
              className="w-full px-4 py-3.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-amber-500 transition"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
              Secure Access Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              className="w-full px-4 py-3.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-amber-500 transition"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-xs rounded-2xl shadow-xl transition uppercase tracking-wider"
            >
              Access {activeSchool.name} Portal →
            </button>
          </div>
        </form>

        <div className="text-center text-[10px] text-slate-500 font-mono">
          🌍 Multi-Tenant SaaS Architecture • Rwanda Education System
        </div>

      </div>
    </div>
  );
}