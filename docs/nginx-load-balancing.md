# Nginx Load Balancing Configuration

This document provides nginx configuration examples for load balancing the Twilio-DialogFlow CX Connector with session affinity (sticky sessions).

## Why Session Affinity?

The connector sets a `DFCX_SESSION` cookie that nginx can use to route requests from the same client to the same backend server. This provides:

- **Consistent Routing**: Requests are routed to the same backend when available
- **Graceful Failover**: If a backend fails, nginx routes to another backend and sticks to it
- **No State Required**: The cookie is just for routing - the connector remains stateless

## Option 1: Nginx Plus (Commercial) - Sticky Cookie

Nginx Plus includes built-in sticky session support with the `sticky` directive.

```nginx
upstream dfcx_backend {
    # Sticky session based on DFCX_SESSION cookie
    sticky cookie DFCX_SESSION expires=1h domain=.example.com path=/;

    server backend1.example.com:3000;
    server backend2.example.com:3000;
    server backend3.example.com:3000;
}

server {
    listen 80;
    server_name dfcx-connector.example.com;

    location / {
        proxy_pass http://dfcx_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Important: Pass cookies to backend
        proxy_pass_header Set-Cookie;
        proxy_cookie_path / /;
    }
}
```

## Option 2: Open Source Nginx - IP Hash

For open-source nginx without the sticky module, use `ip_hash`:

```nginx
upstream dfcx_backend {
    # Route based on client IP address
    ip_hash;

    server backend1.example.com:3000;
    server backend2.example.com:3000;
    server backend3.example.com:3000;
}

server {
    listen 80;
    server_name dfcx-connector.example.com;

    location / {
        proxy_pass http://dfcx_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Pass cookies
        proxy_pass_header Set-Cookie;
        proxy_cookie_path / /;
    }
}
```

**Note**: `ip_hash` works well for most cases but may not work correctly if:
- Clients are behind NAT/proxy (multiple clients share same IP)
- Client IP changes during session (mobile networks)

## Option 3: Open Source Nginx with nginx-sticky-module-ng

Install the open-source sticky module:

```bash
# Ubuntu/Debian
apt-get install nginx-extras

# Or compile from source
git clone https://github.com/bymaximus/nginx-sticky-module-ng.git
./configure --add-module=/path/to/nginx-sticky-module-ng
make && make install
```

Configuration:

```nginx
upstream dfcx_backend {
    # Sticky session using cookie
    sticky name=DFCX_SESSION expires=1h;

    server backend1.example.com:3000;
    server backend2.example.com:3000;
    server backend3.example.com:3000;
}

server {
    listen 80;
    server_name dfcx-connector.example.com;

    location / {
        proxy_pass http://dfcx_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Pass cookies
        proxy_pass_header Set-Cookie;
        proxy_cookie_path / /;
    }
}
```

## Option 4: Hash-based Load Balancing (Consistent Hashing)

Use consistent hashing based on a custom header or cookie:

```nginx
upstream dfcx_backend {
    # Hash based on DFCX_SESSION cookie value
    hash $cookie_DFCX_SESSION consistent;

    server backend1.example.com:3000;
    server backend2.example.com:3000;
    server backend3.example.com:3000;
}

server {
    listen 80;
    server_name dfcx-connector.example.com;

    location / {
        proxy_pass http://dfcx_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Pass cookies
        proxy_pass_header Set-Cookie;
        proxy_cookie_path / /;
    }
}
```

## Complete Production Example with SSL

```nginx
# Redirect HTTP to HTTPS
server {
    listen 80;
    server_name dfcx-connector.example.com;
    return 301 https://$server_name$request_uri;
}

# HTTPS configuration
server {
    listen 443 ssl http2;
    server_name dfcx-connector.example.com;

    # SSL configuration
    ssl_certificate /etc/nginx/ssl/dfcx-connector.crt;
    ssl_certificate_key /etc/nginx/ssl/dfcx-connector.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;

    # Logging
    access_log /var/log/nginx/dfcx-connector-access.log;
    error_log /var/log/nginx/dfcx-connector-error.log;

    location / {
        proxy_pass http://dfcx_backend;

        # Headers
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;

        # Pass cookies (important for sticky sessions)
        proxy_pass_header Set-Cookie;
        proxy_cookie_path / /;
        proxy_cookie_domain localhost $host;

        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;

        # Buffering
        proxy_buffering off;
        proxy_request_buffering off;
    }

    # Health check endpoint (optional - can be used by monitoring)
    location /health {
        proxy_pass http://dfcx_backend/health;
        access_log off;
    }
}

# Backend definition
upstream dfcx_backend {
    # Choose one of these methods:

    # Method 1: IP Hash (simplest for open-source nginx)
    ip_hash;

    # Method 2: Cookie-based consistent hash
    # hash $cookie_DFCX_SESSION consistent;

    # Method 3: Nginx Plus sticky
    # sticky cookie DFCX_SESSION expires=1h domain=.example.com path=/;

    # Backend servers
    server backend1.example.com:3000 max_fails=3 fail_timeout=30s;
    server backend2.example.com:3000 max_fails=3 fail_timeout=30s;
    server backend3.example.com:3000 max_fails=3 fail_timeout=30s;

    # Health checks (Nginx Plus only)
    # health_check interval=10s fails=3 passes=2;
}
```

## Health Checks

### Passive Health Checks (All Nginx Versions)

```nginx
upstream dfcx_backend {
    server backend1.example.com:3000 max_fails=3 fail_timeout=30s;
    server backend2.example.com:3000 max_fails=3 fail_timeout=30s;
    server backend3.example.com:3000 max_fails=3 fail_timeout=30s;
}
```

### Active Health Checks (Nginx Plus Only)

```nginx
upstream dfcx_backend {
    zone dfcx_backend 64k;

    server backend1.example.com:3000;
    server backend2.example.com:3000;
    server backend3.example.com:3000;

    # Active health check
    health_check interval=10s fails=3 passes=2 uri=/health;
}
```

## Testing the Configuration

### 1. Test nginx configuration syntax

```bash
nginx -t
```

### 2. Reload nginx

```bash
nginx -s reload
# or
systemctl reload nginx
```

### 3. Verify sticky sessions

```bash
# Make multiple requests and check the cookie
curl -v https://dfcx-connector.example.com/health

# Check Set-Cookie header for DFCX_SESSION
```

### 4. Test failover

```bash
# Stop one backend server
systemctl stop dfcx-connector-1

# Make requests - should failover to another backend
curl https://dfcx-connector.example.com/health

# Subsequent requests should stick to the new backend
```

## Monitoring

### Check upstream status (Nginx Plus)

```nginx
location /status {
    stub_status;
    allow 127.0.0.1;
    deny all;
}
```

### Log analysis

```bash
# Check which backend handled requests
tail -f /var/log/nginx/dfcx-connector-access.log

# Check for upstream errors
grep "upstream" /var/log/nginx/dfcx-connector-error.log
```

## Recommendations

1. **For Nginx Plus**: Use `sticky cookie` directive (best option)
2. **For Open Source Nginx with sticky module**: Use `sticky name=DFCX_SESSION`
3. **For Open Source Nginx without modules**: Use `hash $cookie_DFCX_SESSION consistent`
4. **Fallback option**: Use `ip_hash` (simplest but has limitations)

All methods will work with the connector's `DFCX_SESSION` cookie.

## Troubleshooting

### Sessions not sticking

**Check**:
- Cookies are being passed through nginx (`proxy_pass_header Set-Cookie`)
- Cookie domain matches your domain
- Client accepts cookies

**Debug**:
```bash
# Check cookie in response
curl -v https://dfcx-connector.example.com/health | grep Set-Cookie

# Check cookie is sent back
curl -v --cookie "DFCX_SESSION=xxx" https://dfcx-connector.example.com/health
```

### Backends not receiving cookies

**Check**:
- `proxy_pass_header Set-Cookie` is set
- `proxy_cookie_path` is configured correctly
- No cookie filters in nginx config

### SSL/TLS issues with cookies

**Ensure**:
- `secure` flag is set on cookies in production
- `proxy_set_header X-Forwarded-Proto https` is set
- Connector's `NODE_ENV=production` to enable secure cookies
