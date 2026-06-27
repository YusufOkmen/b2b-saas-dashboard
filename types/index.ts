import {
  Tenant,
  User,
  Service,
  Appointment,
  Plan,
  UserRole,
  AppointmentStatus,
} from "@prisma/client";

// ─── Re-exports for convenience ────────────────────────────────────────────
export type { Tenant, User, Service, Appointment, Plan };
export { UserRole, AppointmentStatus };

// ─── Prisma relation helpers ────────────────────────────────────────────────
export type TenantWithPlan = Tenant & {
  plan: Plan;
};

export type ServiceWithAppointmentCount = Service & {
  _count: { appointments: number };
};

export type AppointmentWithService = Appointment & {
  service: Pick<Service, "id" | "title" | "durationMin">;
};

// ─── API payload shapes ─────────────────────────────────────────────────────
export type CreateServicePayload = {
  title: string;
  durationMin: number;
  price?: number;
};

export type UpdateServicePayload = Partial<CreateServicePayload>;

export type CreateAppointmentPayload = {
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  notes?: string;
  startTime: string; // ISO 8601
  serviceId: string;
  staffId?: string;
};

export type UpdateAppointmentStatusPayload = {
  status: AppointmentStatus;
};

// ─── Auth ───────────────────────────────────────────────────────────────────
export type LoginPayload = {
  email: string;
  password: string;
};

export type SafeUser = Omit<User, "password">;
