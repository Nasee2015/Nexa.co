# Services & API Abstraction Layer

This directory will contain the centralized HTTP client, API client interceptors, multi-tenant headers, and shared data services.

## Conventions
- Multi-company context (`x-company-id` / tenant header) injection
- Unified error handling and response normalization
- Offline resilience and optimistic caching
