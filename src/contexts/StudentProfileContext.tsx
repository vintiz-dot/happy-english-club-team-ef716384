import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";

interface StudentProfileContextType {
  studentId?: string;
  setStudentId: (id?: string) => void;
  isHydrated?: boolean;
}

const StudentProfileContext = createContext<StudentProfileContextType>({
  setStudentId: () => {},
  isHydrated: false,
});

export { StudentProfileContext };

export function StudentProfileProvider({ children }: { children: ReactNode }) {
  const [studentId, setStudentIdState] = useState<string | undefined>(undefined);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("selected_student_id");
      if (stored) setStudentIdState(stored);
    } catch {
      /* storage unavailable in strict WebView or private mode */
    }
    setIsHydrated(true);
  }, []);

  const setStudentId = useCallback((id?: string) => {
    try {
      if (id) {
        localStorage.setItem("selected_student_id", id);
      } else {
        localStorage.removeItem("selected_student_id");
      }
    } catch {
      /* storage unavailable in strict WebView or private mode */
    }
    setStudentIdState(id);
  }, []);

  return (
    <StudentProfileContext.Provider value={{ studentId, setStudentId, isHydrated }}>
      {children}
    </StudentProfileContext.Provider>
  );
}

export function useStudentProfile() {
  return useContext(StudentProfileContext);
}
