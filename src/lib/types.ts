export type Role = "employer" | "employee";

export type Workplace = {
  id: string;
  name: string;
  owner_id: string;
  invite_code: string;
  timezone: string;
  min_rest_hours: number;
};

export type Profile = {
  id: string;
  full_name: string;
  role: Role;
  workplace_id: string | null;
  position: string | null;
  max_hours_week: number;
  color: string;
  telegram_chat_id: string | null;
};

export type Shift = {
  id: string;
  workplace_id: string;
  date: string;
  start_time: string;
  end_time: string;
  required_staff: number;
  position: string | null;
  note: string | null;
  status: "draft" | "published";
};

export type Assignment = { id: string; shift_id: string; employee_id: string; workplace_id: string };

export type AvailabilityKind = "available" | "preferred" | "unavailable";
export type Availability = {
  id: string;
  employee_id: string;
  date: string;
  start_time: string;
  end_time: string;
  kind: AvailabilityKind;
};

export type TimeOff = {
  id: string;
  employee_id: string;
  start_date: string;
  end_date: string;
  reason: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

export type SwapRequest = {
  id: string;
  assignment_id: string;
  shift_id: string;
  from_employee: string;
  claimed_by: string | null;
  note: string | null;
  status: "open" | "claimed" | "approved" | "rejected" | "cancelled";
  created_at: string;
};

export type Notification = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export type ShiftWithPeople = Shift & { people: Profile[] };

export type ActionState = { ok?: boolean; error?: string; message?: string } | null;
