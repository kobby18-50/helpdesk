# AI-Powered Ticket Management System

## Problem

We recieve hundreds of support emails daily. Our agents manually read, classify and respond to each ticket - which is slow and leads to impersonal, canned responses.

## Solution
Build a ticket management system that uses AI to automatically classify, respond to and route support tickets - delivering faster, more personalised responses to students while freeing up agents for complex issues.

## Features

- Recieve support emails and create tickets
- Auto-generate human-friendly responses using a knowledge base
- Ticket list with filtering and sorting
- Ticket detail view
- AI-powered ticket classification
- AI summaries
- AI-suggested replies
- User management (admin only)
- Dashboard to view and manage all tickets

## Ticket Statuses

Each ticket has exactly one status:

- **Open** - newly created or awaiting action
- **Resolved** - an answer has been provided
- **Closed** - the ticket is complete and no further action is needed

## Ticket Categories

Each ticket belongs to exactly one category:

- **General Question**
- **Technical Question**
- **Refund Request**

## Users & Roles

- **Admin** - the system is deployed with a single admin account. The admin can create and manage agent accounts.
- **Agent** - created by the admin. Agents work on tickets.