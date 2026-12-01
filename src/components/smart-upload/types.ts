/** Shapes shared by the Smart Upload page and its parts (moved unchanged from the page). */
export interface ClassOption { id: string; name: string }
export interface StudentOption { id: string; full_name: string; linked_user_id?: string | null }

export interface UploadJob {
  /** Unique per photo: a phone names every camera photo "image.jpg". */
  id: string;
  fileName: string;
  status: "uploading" | "processing" | "done" | "failed";
  message?: string;
  vocabResult?: any;
  workId?: string;
  studentId?: string;
  classId?: string;
  rescanning?: boolean;
}
