"use client";
import React from "react";

export default function TimetableDispatchRoom() {
  return (
    <div className="p-6 md:p-8 rounded-3xl border-2 shadow-xl space-y-6 bg-gradient-to-br from-amber-50/70 via-blue-50/40 to-white border-amber-500">
      <div className="border-b-2 border-amber-300 pb-4">
        <span className="text-[10px] font-mono uppercase bg-amber-200 text-amber-950 px-2.5 py-1 rounded">TimetableDispatchRoom.tsx</span>
        <h3 className="text-base font-black text-amber-950 mt-1">📤 Dispatch Timetables to Teacher Dashboards</h3>
        <p className="text-xs text-slate-600 mt-1">Confirm clarity and transmit verified timetable packages directly to teachers.</p>
      </div>
      <div className="p-6 bg-white rounded-2xl border-2 border-amber-300 flex justify-between items-center">
        <div>
          <h4 className="font-black text-sm text-slate-900">Primary Level Verified Timetable Package</h4>
          <p className="text-xs text-slate-500">All conflicts resolved. Ready for instant push.</p>
        </div>
        <button
          type="button"
          onClick={() => alert("Timetable package successfully dispatched to all teacher dashboards!")}
          className="px-6 py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl shadow-md cursor-pointer"
        >
          📨 Send to Teacher Dashboards
        </button>
      </div>
    </div>
  );
}