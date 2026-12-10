export interface ExternalDispatchResult {
  channel: 'SMS' | 'EMAIL' | 'WHATSAPP';
  provider: string;
  delivered: boolean;
  status: 'DELIVERED' | 'PROVIDER_NOT_CONFIGURED' | 'DELIVERY_FAILED';
  detail: string;
}

export interface ExternalNotificationConfig {
  smsProvider: string;
  twilioSid?: string;
  twilioToken?: string;
  twilioFrom?: string;
  msg91AuthKey?: string;
  resendApiKey?: string;
  emailFrom?: string;
  whatsappToken?: string;
  whatsappPhoneNumberId?: string;
}

export class NotificationAdapterRegistry {
  constructor(private readonly cfg: ExternalNotificationConfig) {}

  async sendSms(toPhoneE164: string, message: string): Promise<ExternalDispatchResult> {
    if (this.cfg.smsProvider === 'twilio' && this.cfg.twilioSid && this.cfg.twilioToken && this.cfg.twilioFrom) {
      try {
        const body = new URLSearchParams({
          To: toPhoneE164,
          From: this.cfg.twilioFrom,
          Body: message,
        });
        const auth = Buffer.from(`${this.cfg.twilioSid}:${this.cfg.twilioToken}`).toString('base64');
        const res = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${this.cfg.twilioSid}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${auth}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: body.toString(),
          }
        );
        if (!res.ok) {
          return {
            channel: 'SMS',
            provider: 'twilio',
            delivered: false,
            status: 'DELIVERY_FAILED',
            detail: `Twilio responded with HTTP ${res.status}`,
          };
        }
        return {
          channel: 'SMS',
          provider: 'twilio',
          delivered: true,
          status: 'DELIVERED',
          detail: 'Confirmed by Twilio API',
        };
      } catch (err) {
        return {
          channel: 'SMS',
          provider: 'twilio',
          delivered: false,
          status: 'DELIVERY_FAILED',
          detail: (err as Error).message,
        };
      }
    }

    return {
      channel: 'SMS',
      provider: this.cfg.smsProvider || 'none',
      delivered: false,
      status: 'PROVIDER_NOT_CONFIGURED',
      detail: 'SMS provider credentials are not configured; external delivery not claimed.',
    };
  }

  async sendEmail(toEmail: string, subject: string, text: string): Promise<ExternalDispatchResult> {
    if (this.cfg.resendApiKey && this.cfg.emailFrom) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.cfg.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: this.cfg.emailFrom,
            to: [toEmail],
            subject,
            text,
          }),
        });
        if (!res.ok) {
          return {
            channel: 'EMAIL',
            provider: 'resend',
            delivered: false,
            status: 'DELIVERY_FAILED',
            detail: `Resend responded with HTTP ${res.status}`,
          };
        }
        return {
          channel: 'EMAIL',
          provider: 'resend',
          delivered: true,
          status: 'DELIVERED',
          detail: 'Confirmed by Resend API',
        };
      } catch (err) {
        return {
          channel: 'EMAIL',
          provider: 'resend',
          delivered: false,
          status: 'DELIVERY_FAILED',
          detail: (err as Error).message,
        };
      }
    }

    return {
      channel: 'EMAIL',
      provider: 'none',
      delivered: false,
      status: 'PROVIDER_NOT_CONFIGURED',
      detail: 'Email provider credentials are not configured; external delivery not claimed.',
    };
  }

  async sendWhatsApp(toPhoneE164: string, message: string): Promise<ExternalDispatchResult> {
    if (this.cfg.whatsappToken && this.cfg.whatsappPhoneNumberId) {
      try {
        const res = await fetch(
          `https://graph.facebook.com/v21.0/${this.cfg.whatsappPhoneNumberId}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${this.cfg.whatsappToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: toPhoneE164.replace('+', ''),
              type: 'text',
              text: { body: message },
            }),
          }
        );
        if (!res.ok) {
          return {
            channel: 'WHATSAPP',
            provider: 'meta-whatsapp-cloud',
            delivered: false,
            status: 'DELIVERY_FAILED',
            detail: `WhatsApp Cloud API responded with HTTP ${res.status}`,
          };
        }
        return {
          channel: 'WHATSAPP',
          provider: 'meta-whatsapp-cloud',
          delivered: true,
          status: 'DELIVERED',
          detail: 'Confirmed by WhatsApp Cloud API',
        };
      } catch (err) {
        return {
          channel: 'WHATSAPP',
          provider: 'meta-whatsapp-cloud',
          delivered: false,
          status: 'DELIVERY_FAILED',
          detail: (err as Error).message,
        };
      }
    }

    return {
      channel: 'WHATSAPP',
      provider: 'none',
      delivered: false,
      status: 'PROVIDER_NOT_CONFIGURED',
      detail: 'WhatsApp Business Cloud API credentials are not configured; external delivery not claimed.',
    };
  }

  getConfigurationStatus() {
    return {
      smsConfigured:
        this.cfg.smsProvider === 'twilio' &&
        Boolean(this.cfg.twilioSid && this.cfg.twilioToken && this.cfg.twilioFrom),
      emailConfigured: Boolean(this.cfg.resendApiKey && this.cfg.emailFrom),
      whatsappConfigured: Boolean(this.cfg.whatsappToken && this.cfg.whatsappPhoneNumberId),
    };
  }
}
