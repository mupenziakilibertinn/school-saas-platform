"use client";
import React, { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase"; // <-- Adjust path to match your Firebase config file

interface TimetableMenuRoomProps {
  onSelectRoom: (room: string) => void;
  schoolName: string;
}

export default function TimetableMenuRoom({
  onSelectRoom,
  schoolName: propSchoolName,
}: TimetableMenuRoomProps) {
  const params = useParams();
  const schoolId = ((params?.schoolId as string) || "ngs").toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [resolvedSchoolName, setResolvedSchoolName] = useState<string>(
    propSchoolName || "New Generation School"
  );

  useEffect(() => {
    if (propSchoolName && propSchoolName.trim()) {
      setResolvedSchoolName(propSchoolName);
    }
  }, [propSchoolName]);

  useEffect(() => {
    const curId = schoolIdRef.current;

    if (typeof window !== "undefined") {
      const cached = localStorage.getItem(`school_name_${curId}`);
      if (cached && cached.trim()) {
        setResolvedSchoolName((prev) => prev || cached);
      }
    }

    const generalDocRef = doc(db, "schools", curId, "settings", "general");
    const unsubscribeGeneral = onSnapshot(
      generalDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (typeof data.schoolName === "string" && data.schoolName.trim()) {
          setResolvedSchoolName(data.schoolName);
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_name_${curId}`, data.schoolName);
          }
        }
      },
      (error) => {
        console.error("Firestore general settings listener error in TimetableMenuRoom:", error);
      }
    );

    const timetableDocRef = doc(db, "schools", curId, "settings", "timetable");
    const unsubscribeTimetable = onSnapshot(
      timetableDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (typeof data.schoolName === "string" && data.schoolName.trim()) {
          setResolvedSchoolName(data.schoolName);
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_name_${curId}`, data.schoolName);
          }
        }
      },
      (error) => {
        console.error("Firestore timetable settings listener error in TimetableMenuRoom:", error);
      }
    );

    return () => {
      unsubscribeGeneral();
      unsubscribeTimetable();
    };
  }, [schoolId]);

  const rooms = [
    {
      id: "rules",
      title: "RulesRoom",
      subtitle: "Working Days & Rules",
      desc: `Configure working days and bell times for ${resolvedSchoolName}.`,
      icon: "⚙️",
      color:
        "from-blue-900 to-indigo-950 border-blue-500 dark:from-slate-900 dark:to-indigo-950 dark:border-blue-700",
    },
    {
      id: "generator",
      title: "GeneratorRoom",
      subtitle: "Multi-Level Engine",
      desc: "Generate master schedules across active levels.",
      icon: "⚡",
      color:
        "from-blue-950 to-slate-900 border-emerald-500 dark:from-slate-900 dark:to-slate-950 dark:border-emerald-700",
    },
    {
      id: "classView",
      title: "ClassRoom",
      subtitle: "Class Timetable",
      desc: "View unmixed class stream schedules.",
      icon: "📖",
      color:
        "from-indigo-950 to-slate-950 border-indigo-400 dark:from-slate-900 dark:to-slate-950 dark:border-indigo-700",
    },
    {
      id: "teacherView",
      title: "TeacherRoom",
      subtitle: "Teacher Workload",
      desc: "Inspect teacher schedules and periods.",
      icon: "👨‍🏫",
      color:
        "from-slate-900 to-blue-950 border-cyan-500 dark:from-slate-900 dark:to-slate-950 dark:border-cyan-700",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {rooms.map((room) => (
          <button
            key={room.id}
            type="button"
            onClick={() => onSelectRoom(room.id)}
            className={`p-3.5 rounded-2xl bg-gradient-to-br ${room.color} text-white border-2 shadow-md hover:scale-[1.02] transition text-left flex flex-col justify-between cursor-pointer group`}
          >
            <div>
              <div className="flex justify-between items-start mb-2">
                <span className="text-xl p-2 bg-white/10 dark:bg-white/5 rounded-xl group-hover:bg-amber-400 group-hover:text-slate-950 transition">
                  {room.icon}
                </span>
                <span className="text-[9px] font-mono bg-white/20 dark:bg-slate-800 px-1.5 py-0.5 rounded text-amber-300">
                  Ready
                </span>
              </div>
              <h3 className="text-xs font-black text-white leading-tight">{room.title}</h3>
              <p className="text-[10px] font-bold text-amber-300 mt-0.5">{room.subtitle}</p>
              <p className="text-[10px] text-slate-300 dark:text-slate-400 mt-1.5 leading-snug line-clamp-2">
                {room.desc}
              </p>
            </div>

            <div className="pt-2 text-[10px] font-black text-amber-300 flex items-center space-x-1">
              <span>Open ➔</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}