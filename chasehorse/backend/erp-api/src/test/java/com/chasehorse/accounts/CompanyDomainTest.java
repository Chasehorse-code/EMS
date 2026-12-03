package com.chasehorse.accounts;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/** A public GST number alone must never link a stranger to a company's shipments. */
class CompanyDomainTest {

    @Test
    void sameCompanyDomainLinks() {
        assertTrue(AccountService.sameCompanyDomain("ravi@apexsteel.in", "accounts@ApexSteel.in"));
    }

    @Test
    void differentDomainDoesNotLink() {
        assertFalse(AccountService.sameCompanyDomain("attacker@evil.com", "accounts@apexsteel.in"));
    }

    @Test
    void freeMailNeverLinksEvenIfCompanyUsesIt() {
        assertFalse(AccountService.sameCompanyDomain("someone@gmail.com", "apexsteel@gmail.com"));
    }

    @Test
    void missingCompanyEmailDoesNotLink() {
        assertFalse(AccountService.sameCompanyDomain("ravi@apexsteel.in", null));
        assertFalse(AccountService.sameCompanyDomain("ravi@apexsteel.in", ""));
    }
}
