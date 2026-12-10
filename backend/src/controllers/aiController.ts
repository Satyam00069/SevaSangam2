import { Request, Response } from 'express';
import type { GeminiAiService } from '../services/geminiService.js';
import { UnauthorizedError } from '../utils/errors.js';

export class AiController {
  constructor(private readonly aiService: GeminiAiService) {}

  classify = async (req: Request, res: Response) => {
    const result = await this.aiService.classifyRequest(req.body);
    res.status(200).json({
      success: true,
      data: result,
    });
  };

  getRequestAnalysis = async (req: Request, res: Response) => {
    const requestId = String(req.params.requestId);
    const result = await this.aiService.getAnalysisForRequest(requestId);
    res.status(200).json({
      success: true,
      data: result,
    });
  };

  humanReview = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const requestId = String(req.params.requestId);
    const analysis = await this.aiService.submitHumanReview(
      req.auth,
      requestId,
      req.body.approvedPriority
    );
    res.status(200).json({
      success: true,
      data: { analysis },
    });
  };

  recommendNgos = async (req: Request, res: Response) => {
    const requestId = String(req.params.requestId);
    const result = await this.aiService.recommendNgosForRequest(requestId);
    res.status(200).json({
      success: true,
      data: result,
    });
  };

  translateOrAssist = async (req: Request, res: Response) => {
    const result = await this.aiService.translateOrAssist(req.body);
    res.status(200).json({
      success: true,
      data: result,
    });
  };

  resourcePlan = async (req: Request, res: Response) => {
    const result = await this.aiService.recommendResourcePlan(req.body.region);
    res.status(200).json({
      success: true,
      data: result,
    });
  };

  analyseImage = async (req: Request, res: Response) => {
    const result = await this.aiService.analyseDisasterImage(req.body);
    res.status(200).json({
      success: true,
      data: result,
    });
  };

  listLogs = async (req: Request, res: Response) => {
    const limit = req.query.limit ? Math.min(Number(req.query.limit) || 50, 200) : 50;
    const logs = await this.aiService.listModelLogs(limit);
    res.status(200).json({
      success: true,
      data: { logs },
    });
  };
}
