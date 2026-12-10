import { MailService } from './mail.service';

const sendMail = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: jest.fn(() => ({ sendMail })) }));

describe('MailService', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
    sendMail.mockReset();
  });

  it('keeps mail in the outbox and sends nothing without SMTP_HOST', async () => {
    delete process.env.SMTP_HOST;
    const mail = new MailService();
    await mail.send({ to: 'a@example.test', subject: 'Hi', text: 'Code is 123456' });
    expect(sendMail).not.toHaveBeenCalled();
    expect(mail.outbox[0]).toMatchObject({ to: 'a@example.test', text: 'Code is 123456' });
    expect(mail.enabled).toBe(false);
  });

  it('sends over SMTP and drops the text once delivered', async () => {
    Object.assign(process.env, {
      SMTP_HOST: 'smtp.example.test',
      SMTP_USER: 'noreply@example.test',
      SMTP_PASSWORD: 'secret',
      MAIL_FROM: 'DoctorDM <noreply@example.test>',
      MAIL_REPLY_TO: 'info@example.test',
    });
    sendMail.mockResolvedValue({});
    const mail = new MailService();
    await mail.send({ to: 'a@example.test', subject: 'Hi', text: 'Code is 123456' });
    expect(sendMail).toHaveBeenCalledWith({
      from: 'DoctorDM <noreply@example.test>',
      replyTo: 'info@example.test',
      to: 'a@example.test',
      subject: 'Hi',
      text: 'Code is 123456',
    });
    expect(mail.outbox[0]).toMatchObject({ delivery: 'sent' });
    expect(mail.outbox[0]!.text).not.toContain('123456');
  });

  it('logs a failed send instead of throwing', async () => {
    Object.assign(process.env, {
      SMTP_HOST: 'smtp.example.test',
      SMTP_USER: 'noreply@example.test',
      SMTP_PASSWORD: 'secret',
    });
    sendMail.mockRejectedValue(new Error('auth failed'));
    const mail = new MailService();
    await expect(
      mail.send({ to: 'a@example.test', subject: 'Hi', text: 'x' }),
    ).resolves.toBeUndefined();
    expect(mail.outbox[0]).toMatchObject({ delivery: 'failed', text: 'x' });
  });
});
