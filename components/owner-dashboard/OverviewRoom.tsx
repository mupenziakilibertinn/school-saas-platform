"use client";

import React from "react";
import { useSchool } from "@/context/SchoolContext";

export default function OverviewRoom({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { students, teachers, academicYear, currentTerm } = useSchool();

  // Calculate separate counts for female and male students
  const femaleCount = students.filter((s) => s.gender === "Female").length;
  const maleCount = students.filter((s) => s.gender === "Male").length;

  return (
    <div className="space-y-8 animate-fadeIn max-w-6xl mx-auto">
      
      {/* Top Bar with Menu Trigger */}
      <div className="flex justify-between items-center bg-[#F8FAFC] border border-slate-300/80 px-6 py-4 rounded-2xl shadow-md">
        <div className="flex items-center space-x-3">
          <span className="w-3 h-3 rounded-full bg-amber-500 animate-pulse"></span>
          <span className="text-xs font-black text-slate-900 uppercase tracking-widest">
            New Generation School — Executive Dashboard
          </span>
        </div>

        <button
          onClick={onOpenMenu}
          className="px-5 py-2.5 bg-amber-700 hover:bg-amber-800 text-white font-extrabold text-xs rounded-xl transition shadow-md flex items-center space-x-2"
        >
          <span>☰</span>
          <span>Open Menu Rooms</span>
        </button>
      </div>

      {/* Full-Screen Immersive Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-[#111827] to-slate-900 text-white p-10 md:p-14 rounded-3xl border border-slate-700/80 shadow-2xl relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
        
        <div className="relative z-10 space-y-6">
          <div className="inline-flex items-center space-x-2 bg-amber-500/10 border border-amber-500/30 text-amber-300 px-3.5 py-1.5 rounded-full text-xs font-black tracking-widest uppercase">
            <span>🌟 Executive Owner Portal</span>
          </div>

          <div className="space-y-2">
            <h2 className="text-3xl md:text-5xl font-black text-white tracking-tight">
              New Generation School
            </h2>
            <p className="text-base text-slate-300 max-w-3xl font-medium">
              Welcome back, Institutional Administrator. You are successfully managing your institution's academic suite, student registries, and staff assignments from a centralized command hub.
            </p>
          </div>

          <div className="pt-4 flex flex-wrap gap-6 text-xs font-mono text-slate-300 border-t border-slate-800/80">
            <div>📍 Location: <span className="text-white font-bold">Kigali, Rwanda</span></div>
            <div>🎯 School Motto: <span className="text-amber-300 font-bold italic">"Excellence and Integrity in Education"</span></div>
          </div>
        </div>
      </div>

      {/* Live Breakdown Statistics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-[#F8FAFC] border border-slate-300/80 p-6 rounded-3xl shadow-lg space-y-2">
          <span className="text-xs font-extrabold text-slate-500 uppercase">Total Students</span>
          <div className="text-3xl font-black text-slate-900">{students.length}</div>
          <div className="flex space-x-3 text-[11px] font-bold pt-1">
            <span className="text-pink-700 bg-pink-100 px-2 py-0.5 rounded-md border border-pink-200">Female: {femaleCount}</span>
            <span className="text-blue-700 bg-blue-100 px-2 py-0.5 rounded-md border border-blue-200">Male: {maleCount}</span>
          </div>
        </div>

        <div className="bg-[#F8FAFC] border border-slate-300/80 p-6 rounded-3xl shadow-lg space-y-2">
          <span className="text-xs font-extrabold text-slate-500 uppercase">Teaching Staff</span>
          <div className="text-3xl font-black text-slate-900">{teachers.length}</div>
          <p className="text-[11px] text-amber-700 font-bold pt-1">Assigned to class streams</p>
        </div>

        <div className="bg-[#F8FAFC] border border-slate-300/80 p-6 rounded-3xl shadow-lg space-y-2">
          <span className="text-xs font-extrabold text-slate-500 uppercase">Active Academic Year</span>
          <div className="text-3xl font-black text-slate-900">{academicYear}</div>
          <p className="text-[11px] text-blue-700 font-bold pt-1">Standard Rwandan Calendar</p>
        </div>

        <div className="bg-[#F8FAFC] border border-slate-300/80 p-6 rounded-3xl shadow-lg space-y-2">
          <span className="text-xs font-extrabold text-slate-500 uppercase">Current Term</span>
          <div className="text-3xl font-black text-slate-900">{currentTerm}</div>
          <p className="text-[11px] text-purple-700 font-bold pt-1">Evaluation period open</p>
        </div>
      </div>

    </div>
  );
}