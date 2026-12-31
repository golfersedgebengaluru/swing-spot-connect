# Backend function rules

- Transactional WhatsApp notifications use fixed approved templates, explicit member consent, server-only event data and a private deduplicated delivery log; booking, billing and email outcomes never depend on WhatsApp delivery.

- Birdie online purchases and renewals snapshot catalogue terms at checkout and use shared captured-payment completion for confirmation, webhooks and recovery; category activation, hours, dated terms and paid invoices commit atomically so retries cannot partially fulfill sales.
