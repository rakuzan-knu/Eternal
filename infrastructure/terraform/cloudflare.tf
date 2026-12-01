# Cloudflare WAF, Rate Limiting, and Security Headers (Free Tier)

locals {
  cloudflare_enabled = (
    var.cloudflare_api_token != "dummy_cloudflare_token" &&
    var.cloudflare_api_token != "" &&
    var.cloudflare_zone_id != "dummy_zone_id" &&
    var.cloudflare_zone_id != ""
  )
}

resource "cloudflare_ruleset" "waf_custom_rules" {
  count       = local.cloudflare_enabled ? 1 : 0
  zone_id     = var.cloudflare_zone_id
  name        = "${var.app_name}-waf-custom"
  description = "Custom WAF rules for ${var.domain_name}"
  kind        = "zone"
  phase       = "http_request_firewall_custom"

  rules {
    action      = "block"
    expression  = "(http.user_agent eq \"\" or http.request.uri.path contains \"/.env\" or http.request.uri.path contains \"/wp-login.php\")"
    description = "Block empty User-Agent and common scanner probes"
    enabled     = true
  }
}

resource "cloudflare_ruleset" "rate_limiting" {
  count       = local.cloudflare_enabled ? 1 : 0
  zone_id     = var.cloudflare_zone_id
  name        = "${var.app_name}-rate-limiting"
  description = "Edge rate limiting for ${var.domain_name}"
  kind        = "zone"
  phase       = "http_ratelimit"

  rules {
    action      = "block"
    expression  = "(http.request.uri.path matches \"^/api/auth/\")"
    description = "Rate limit auth endpoints"
    enabled     = true

    ratelimit {
      characteristics     = ["cf.colo.id", "ip.src"]
      period              = 10
      requests_per_period = 20
      mitigation_timeout  = 60
    }
  }
}

resource "cloudflare_ruleset" "security_headers" {
  count       = local.cloudflare_enabled ? 1 : 0
  zone_id     = var.cloudflare_zone_id
  name        = "${var.app_name}-security-headers"
  description = "Enforce security response headers for ${var.domain_name}"
  kind        = "zone"
  phase       = "http_response_headers_transform"

  rules {
    action      = "rewrite"
    expression  = "true"
    description = "Set baseline security headers"
    enabled     = true

    action_parameters {
      headers {
        name      = "Strict-Transport-Security"
        operation = "set"
        value     = "max-age=31536000; includeSubDomains; preload"
      }
      headers {
        name      = "X-Content-Type-Options"
        operation = "set"
        value     = "nosniff"
      }
      headers {
        name      = "X-Frame-Options"
        operation = "set"
        value     = "DENY"
      }
      headers {
        name      = "Referrer-Policy"
        operation = "set"
        value     = "strict-origin-when-cross-origin"
      }
    }
  }
}
