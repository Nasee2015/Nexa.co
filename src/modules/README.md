# Modular ERP Architecture

This directory is reserved for domain-specific business modules. Each module will be isolated into its own domain package with dedicated:
- `components/` (Domain-specific presentation widgets)
- `hooks/` (Domain-specific data fetching and mutation hooks)
- `services/` (Domain API endpoints and business logic)
- `types/` (Domain-specific models and DTOs)

## Planned Modules (Future Phases)
- `crm/`: Customer Relationship Management, Leads, Opportunities, Accounts
- `finance/`: General Ledger, Accounts Receivable/Payable, Multi-Currency, Invoicing
- `hr/`: Employees, Payroll, Leave Management, Org Chart
- `inventory/`: Warehouses, Stock Tracking, Purchase Orders, Suppliers
- `analytics/`: Cross-company consolidation and reporting
