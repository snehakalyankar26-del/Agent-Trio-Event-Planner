export const EVENT_TYPES = [
  'College Fest',
  'Workshop',
  'Birthday Party',
  'Wedding',
  'Corporate Meetup',
  'Other',
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export const VENUE_TYPES = [
  'Indoor Auditorium',
  'Campus Ground / Open Air',
  'Hotel Banquet Hall',
  'Conference Room',
  'Backyard / Private Terrace',
  'Community Center',
  'Hybrid / Flexible',
] as const;

export type Severity = 'critical' | 'major' | 'minor';

export type IssueCategory = 'budget' | 'timing' | 'essentials' | 'capacity' | 'deadline';

export type Priority = 'high' | 'medium' | 'low';

export type AgentName = 'Mastermind' | 'Workhorse' | "Devil's Advocate";

export interface EventInput {
  eventType: EventType;
  date: string;
  budget: number;
  guests: number;
  venueType?: string;
  startTime?: string;
  specialNotes?: string;
}

export interface MastermindStep {
  id: string;
  order: number;
  title: string;
  category: string;
  description: string;
  maxBudgetSharePct: number;
  maxBudgetAmount: number;
  timeWindow: string;
  canRunInParallel: boolean;
  dependsOn: string[];
}

export interface MastermindPlan {
  summary: string;
  steps: MastermindStep[];
}

export interface ScheduleItem {
  id: string;
  stepId: string;
  startTime: string;
  endTime: string;
  activity: string;
  owner: string;
  location?: string;
}

export interface BudgetItem {
  stepId: string;
  category: string;
  amount: number;
  percentage: number;
  notes: string;
}

export interface ChecklistItem {
  id: string;
  stepId: string;
  task: string;
  deadlineDaysBefore: number;
  priority: Priority;
  owner: string;
  completed: boolean;
}

export interface WorkhorseStepOutput {
  stepId: string;
  scheduleItems: ScheduleItem[];
  budgetItems: BudgetItem[];
  checklistItems: ChecklistItem[];
}

export interface AuditIssue {
  id: string;
  severity: Severity;
  category: IssueCategory;
  stepId: string;
  title: string;
  description: string;
  recommendation: string;
}

export interface DevilsAdvocateAudit {
  approved: boolean;
  overallRiskScore: number;
  summary: string;
  issues: AuditIssue[];
}

export interface AgentActivityEvent {
  id: string;
  timestamp: string;
  round: number;
  agent: AgentName;
  status: 'started' | 'completed' | 'revision_requested' | 'fallback';
  message: string;
  details?: string;
  issuesFound?: number;
  durationMs?: number;
}

export interface RiskAndFixEntry {
  id: string;
  round: number;
  severity: Severity;
  category: IssueCategory;
  stepId: string;
  issueTitle: string;
  issueDescription: string;
  fixApplied: string;
  resolved: boolean;
}

export interface VerificationChecks {
  budgetMatchesTotal: boolean;
  noScheduleClashes: boolean;
  essentialsCovered: boolean;
}

export interface VerifiedPlan {
  input: EventInput;
  mode: 'live' | 'demo';
  providerUsed: string;
  mastermind: MastermindPlan;
  schedule: ScheduleItem[];
  budgetSplit: BudgetItem[];
  checklist: ChecklistItem[];
  risksAndFixes: RiskAndFixEntry[];
  activityLog: AgentActivityEvent[];
  roundsCompleted: number;
  remainingMinorIssues: AuditIssue[];
  verifiedAt: string;
  verificationChecks: VerificationChecks;
}
