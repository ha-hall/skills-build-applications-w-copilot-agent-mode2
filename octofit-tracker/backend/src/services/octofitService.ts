import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function serializeActivity(activity: { user: unknown; team: unknown; [key: string]: unknown }) {
  return {
    ...activity,
    user: typeof activity.user === 'object' && activity.user !== null && '_id' in activity.user
      ? String((activity.user as { _id: unknown })._id)
      : String(activity.user),
    team: typeof activity.team === 'object' && activity.team !== null && '_id' in activity.team
      ? String((activity.team as { _id: unknown })._id)
      : String(activity.team),
  };
}

export async function listActivities() {
  const activities = await Activity.find().lean();
  return activities.map((activity) => serializeActivity(activity));
}

export async function createActivity(input: unknown) {
  if (!isObject(input)) throw httpError(400, 'Invalid activity');
  const { userId, teamId, type, minutes } = input;
  if (typeof userId !== 'string' || typeof teamId !== 'string' || typeof type !== 'string' || typeof minutes !== 'number') {
    throw httpError(400, 'Invalid activity');
  }
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(teamId) || minutes < 1) {
    throw httpError(400, 'Invalid activity');
  }
  const [user, team] = await Promise.all([
    User.findById(userId).select('_id'),
    Team.findById(teamId).select('_id'),
  ]);
  if (!user || !team) throw httpError(404, 'User or team not found');
  const activity = await Activity.create({
    user: user._id,
    team: team._id,
    type,
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
  return serializeActivity(activity.toObject());
}

export async function listTeams() {
  const teams = await Team.find().lean();
  return teams.map((team) => ({
    ...team,
    members: team.members.map((member) => String(member)),
  }));
}

export async function createTeam(input: unknown) {
  if (!isObject(input)) throw httpError(400, 'Invalid team');
  const { name, mascot, members = [] } = input;
  if (typeof name !== 'string' || !name.trim()) throw httpError(400, 'Team name is required');
  if (typeof mascot !== 'string' || !mascot.trim()) throw httpError(400, 'Team mascot is required');
  if (!Array.isArray(members) || members.some((member) => typeof member !== 'string' || !mongoose.isValidObjectId(member))) {
    throw httpError(400, 'Invalid team members');
  }
  if (members.length > 0) {
    const found = await User.countDocuments({ _id: { $in: members } });
    if (found !== members.length) throw httpError(404, 'Team member not found');
  }
  const team = await Team.create({ name: name.trim(), mascot: mascot.trim(), members });
  return {
    ...team.toObject(),
    members: team.members.map((member) => String(member)),
  };
}

export async function getLeaderboard() {
  const teams = await Team.find().lean();
  const activities = await Activity.find().lean();
  const totals = new Map<string, number>();
  for (const activity of activities) {
    const teamId = String(activity.team);
    totals.set(teamId, (totals.get(teamId) ?? 0) + activity.points);
  }
  return teams
    .map((team) => ({
      teamName: team.name,
      totalPoints: totals.get(String(team._id)) ?? 0,
    }))
    .sort((a, b) => b.totalPoints - a.totalPoints || a.teamName.localeCompare(b.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const normalizedEmail = decodeURIComponent(userEmail).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) throw httpError(404, 'User not found');

  const recentActivity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  const activityFocus: Record<string, string> = {
    run: 'endurance',
    cycle: 'endurance',
    walk: 'mobility',
    strength: 'strength',
  };
  const focus = recentActivity ? activityFocus[recentActivity.type.toLowerCase()] ?? user.fitnessGoal : user.fitnessGoal;
  const workouts = await Workout.find({ focus }).lean();
  if (workouts.length === 0) {
    const fallback = await Workout.find().lean();
    if (fallback.length === 0) return [];
  }
  const suggestions = workouts.map((workout) => ({
    ...workout,
    reason: recentActivity
      ? `Matched to your recent ${recentActivity.type} activity and ${focus} focus.`
      : `Matched to your ${focus} fitness goal.`,
  }));
  if (suggestions.length > 0) return suggestions;

  const fallback = await Workout.find().lean();
  return fallback.map((workout) => ({
    ...workout,
    reason: `Matched to your ${focus} fitness goal or recent activity pattern.`,
  }));
}

export { User };
