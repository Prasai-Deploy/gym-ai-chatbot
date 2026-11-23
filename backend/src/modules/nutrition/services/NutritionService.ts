import { calendarDate, calendarDayWindow } from '../../../shared/time/calendarDay';
import { NutritionRepository } from '../repositories/NutritionRepository';
import { Result, ok, fail } from '@shared/core/Result';
import { AppError } from '@errors/AppError';
import { NutritionLogRecord, WaterLogRecord, CreateNutritionLogDTO, UpdateNutritionLogDTO, AddWaterLogDTO } from '../domain/NutritionSchemas';
import { logger } from '@logger/index';

export class NutritionService {
  constructor(private readonly repository: NutritionRepository) {}

  public async getDailySummary(userId: string, dateStr?: string, timezone = 'UTC'): Promise<Result<{
    date: string;
    totalCalories: number;
    totalProtein: number;
    totalCarbs: number;
    totalFats: number;
    totalWaterMl: number | null;
    hydrationAvailable: boolean;
    hydrationError: string | null;
    targets: any;
    targetsAvailable: boolean;
    targetProgress: number | null;
    timezone: string;
    meals: NutritionLogRecord[];
  }, AppError>> {
    const targetDate = dateStr || calendarDate(timezone);
    calendarDayWindow(targetDate, timezone);
    const logsRes = await this.repository.getDailyLogs(userId, targetDate);
    if (logsRes.isFailure()) return logsRes as Result<any, AppError>;

    const waterRes = await this.repository.getWaterLogs(userId, targetDate, timezone);
    const targetsRes = await this.repository.getTargets(userId);

    const meals = logsRes.value;
    const totalCalories = meals.reduce((sum: number, m: NutritionLogRecord) => sum + Number(m.calories || 0), 0);
    const totalProtein = meals.reduce((sum: number, m: NutritionLogRecord) => sum + Number(m.protein_g || 0), 0);
    const totalCarbs = meals.reduce((sum: number, m: NutritionLogRecord) => sum + Number(m.carbs_g || 0), 0);
    const totalFats = meals.reduce((sum: number, m: NutritionLogRecord) => sum + Number(m.fats_g || 0), 0);

    const waterLogs = waterRes.isSuccess() ? waterRes.value : [];
    const totalWaterMl = waterLogs.reduce((sum: number, w: WaterLogRecord) => sum + Number(w.amount_ml || 0), 0);

    return ok({
      date: targetDate,
      totalCalories,
      totalProtein,
      totalCarbs,
      totalFats,
      totalWaterMl: waterRes.isSuccess() ? totalWaterMl : null,
      hydrationAvailable: waterRes.isSuccess(), hydrationError: waterRes.isFailure() ? 'Water history could not be loaded. Please retry.' : null,
      targets: targetsRes.isSuccess() ? targetsRes.value : null,
      targetsAvailable: targetsRes.isSuccess(), timezone,
      targetProgress: targetsRes.isSuccess() ? this.targetProgress(targetsRes.value, [totalCalories, totalProtein, totalCarbs, totalFats]) : null,
      meals,
    });
  }

  private targetProgress(targets: any, amounts: number[]): number | null {
    const fractions = ['calorie_target_kcal', 'protein_target_g', 'carbs_target_g', 'fat_target_g']
      .flatMap((key, index) => Number(targets?.[key]) > 0 ? [Math.min(amounts[index] / Number(targets[key]), 1)] : []);
    return fractions.length ? Math.round(fractions.reduce((sum, value) => sum + value, 0) / fractions.length * 100) : null;
  }

  public async getMealHistory(userId: string) { return this.repository.getLogsRange(userId, 200); }

  public async createMealLog(userId: string, dto: CreateNutritionLogDTO): Promise<Result<NutritionLogRecord, AppError>> {
    return this.repository.createNutritionLog(userId, dto);
  }

  public async updateMealLog(logId: string, userId: string, dto: UpdateNutritionLogDTO): Promise<Result<NutritionLogRecord, AppError>> {
    return this.repository.updateNutritionLog(logId, userId, dto);
  }

  public async deleteMealLog(logId: string, userId: string): Promise<Result<void, AppError>> {
    return this.repository.deleteNutritionLog(logId, userId);
  }

  public async getWaterLogs(userId: string, dateStr?: string, timezone = 'UTC'): Promise<Result<WaterLogRecord[], AppError>> {
    const targetDate = dateStr || calendarDate(timezone);
    calendarDayWindow(targetDate, timezone);
    return this.repository.getWaterLogs(userId, targetDate, timezone);
  }

  public async addWaterLog(userId: string, dto: AddWaterLogDTO): Promise<Result<WaterLogRecord, AppError>> {
    return this.repository.addWaterLog(userId, dto);
  }

  public async deleteWaterLog(logId: string, userId: string): Promise<Result<void, AppError>> {
    return this.repository.deleteWaterLog(logId, userId);
  }
}
